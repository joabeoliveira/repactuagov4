# Runbook operacional — piloto interno

Este roteiro prepara uma implantação restrita para avaliação interna. **Os valores e cálculos do sistema continuam demonstrativos (DEMO), não homologados e não validados para embasar decisões oficiais, pagamentos ou reconhecimento de direitos.** O piloto serve para avaliar fluxos e identificar ajustes; não representa autorização para uso decisório.

O repositório não define um processo de implantação completo nem uma ferramenta de migração com histórico/versionamento. Trate cada implantação como mudança operacional controlada: registre a versão do código, faça backup, ensaie em ambiente separado e confira a prontidão antes de liberar acesso.

## 1. Pré-requisitos e escopo do piloto

- Repositório e imagem construídos a partir de um commit identificado; dependências instaladas pelo lockfile (`npm ci`) durante o build Docker.
- Serviço PostgreSQL persistente, com backup externo ao volume da aplicação e acesso de rede limitado à aplicação e à administração.
- Aplicação acessível apenas pela VPN/rede interna ou por uma lista de IPs autorizados no EasyPanel/proxy. A interface não exige login para editar cenários DEMO e consultas de IA são anônimas; portanto, **não exponha o endereço publicamente para chamar o piloto de controlado**.
- Domínio interno com HTTPS e proxy reverso para a porta 3000 do contêiner.
- Responsável operacional capaz de consultar logs do EasyPanel, testar health checks e restaurar PostgreSQL.
- Chaves de provedor de IA somente se a equipe decidir habilitar pesquisa/sugestões. Sem chaves, mantenha os recursos de IA indisponíveis e avalie os demais fluxos.

Defina antes do piloto o grupo de usuários, janela, responsável por suporte, canal de registro de problemas e critério para interromper o acesso. O controle de acesso deve estar no VPN/proxy/firewall; a autenticação da aplicação serve para salvar e abrir planilhas, não para proteger todo o uso da aplicação.

## 2. Configuração de ambiente

Configure os valores no gerenciador de variáveis do serviço no EasyPanel; não os grave no Git, em imagens, tickets ou mensagens. `.env.example` documenta os nomes atualmente suportados:

| Variável | Uso e cuidados |
| --- | --- |
| `DATABASE_URL` | URL PostgreSQL usada pela aplicação e scripts. Use credencial exclusiva, senha forte e conexão privada. |
| `BETTER_AUTH_URL` | URL canônica do serviço. Em produção precisa usar `https://` e corresponder ao domínio servido pelo proxy. |
| `BETTER_AUTH_SECRET` | Segredo aleatório com pelo menos 32 caracteres. Guarde no cofre do EasyPanel; não reutilize segredo de desenvolvimento. |
| `TRUSTED_PROXY_IP_HEADER` | Opcional; atualmente documentado com `x-forwarded-for`. Configure apenas quando o proxy de confiança **substitui** o cabeçalho enviado pelo cliente. Veja a seção 4. |
| `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY` | Chaves opcionais dos provedores suportados. Habilite somente os provedores aprovados para o piloto. |
| `OPENAI_MODEL`, `DEEPSEEK_MODEL`, `GEMINI_MODEL` | Identificadores de modelo configuráveis; use os valores suportados/aprovados pela equipe. Os valores de `.env.example` são exemplos do projeto, não garantia de disponibilidade ou preço. |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | Temporários para a criação do primeiro administrador. Defina apenas durante a execução controlada do script e remova imediatamente depois. Senha entre 12 e 128 caracteres. |

`POSTGRES_DB`, `POSTGRES_USER` e `POSTGRES_PASSWORD` são usados pelo `docker-compose.yml` de desenvolvimento local. O compose deste repositório sobe apenas um PostgreSQL local em `127.0.0.1:54329`; ele não configura o serviço de produção no EasyPanel. Não presuma nomes adicionais de variáveis de proxy, migração, custos ou limites: a aplicação não os documenta.

No EasyPanel, configure o serviço para construir pelo `Dockerfile`, preservar a porta interna `3000` e encaminhar o domínio HTTPS à aplicação. Não publique a porta do PostgreSQL na Internet. A imagem roda como usuário sem privilégios e define `HOSTNAME=0.0.0.0` e `PORT=3000`.

## 3. Preparação do banco e versão do schema

O aplicativo não executa preparação automática do schema no início. `scripts/prepare-auth.ts` chama as migrações do Better Auth e aplica DDL idempotente para tabelas de cotas de IA, documentos e versões de planilhas, índices, chaves estrangeiras e trigger de imutabilidade das versões. **Esse script não mantém tabela de histórico de migrações nem identifica uma versão do schema.** A repetição de alguns comandos é segura por construção, mas alterações em constraints/triggers podem afetar dados e devem ser revisadas para a versão exata do código.

Procedimento para cada release que exigir preparação:

1. Identifique commit/tag da aplicação e inspecione `scripts/prepare-auth.ts` nessa revisão. Confirme o destino lendo `DATABASE_URL` sem expor a senha nos logs.
2. Faça backup consistente conforme seção 7 e ensaie a restauração em uma base isolada. Nunca use uma base de produção para ensaios ou testes de integração.
3. Execute a preparação primeiro em staging, com a mesma versão do PostgreSQL e um clone descartável/anonimizado representativo. Confira a prontidão e os fluxos de autenticação, salvamento e abertura de versões.
4. Para produção, execute o script a partir de ambiente administrativo confiável, com a revisão do código correspondente e `DATABASE_URL` apontando para o banco alvo. O comando usado pelo projeto é:

   ```sh
   node --env-file=.env.local --import tsx scripts/prepare-auth.ts
   ```

   `.env.local` é o mecanismo documentado para execução local; em ambiente administrativo, disponibilize as mesmas variáveis por mecanismo seguro e não as imprima. Não execute este comando dentro de um shell público do contêiner sem controle de acesso.
5. Consulte `https://<domínio-interno>/api/health/ready`; só prossiga quando retornar HTTP 200. Se retornar 503, examine conectividade e logs e mantenha o acesso restrito.
6. Registre no controle operacional o commit implantado, data, operador, backup correspondente e resultado. Esse registro é operacional; não é uma versão de schema criada pelo aplicativo.

Não faça downgrade de código esperando que o schema volte automaticamente: este repositório não oferece rollback de schema. Em falha de mudança de estrutura, mantenha o serviço fora do alcance dos usuários e restaure o backup em procedimento controlado, avaliando a perda de gravações feitas depois dele.

## 4. EasyPanel, proxy reverso e endereços confiáveis

- Configure domínio privado/interno, TLS/HTTPS e encaminhamento para a porta interna `3000` do serviço Docker. A terminação TLS deve preservar o host e encaminhar corretamente o tráfego HTTPS.
- Aplique autenticação/restrição de rede no proxy, VPN ou firewall. A aplicação não exige login para editar a planilha DEMO e a rota de IA anônima não é bloqueada por login.
- Não confie em `X-Forwarded-For` enviado diretamente por visitantes. Se o proxy não remover/substituir esse cabeçalho e definir um valor confiável, **deixe `TRUSTED_PROXY_IP_HEADER` sem configuração**. Nesse caso todos os visitantes anônimos compartilham uma cota diária; isso é preferível a permitir que o cliente forje endereços para contornar limite.
- Se o proxy confiável sobrescrever o cabeçalho com o endereço real, configure `TRUSTED_PROXY_IP_HEADER=x-forwarded-for` conforme `.env.example` e teste, de fora e de dentro da rede, que o valor recebido é o endereço observado pelo proxy. O código aceita o nome configurado como cabeçalho; use somente cabeçalho que o proxy efetivamente sanitiza.
- Limite o acesso administrativo do EasyPanel e ao banco. Não publique painel, porta PostgreSQL, console de contêiner ou credenciais em URL pública.

## 5. Health check e prontidão

- `GET /api/health` é liveness simples e retorna `{"status":"ok"}`. Ele não comprova conectividade com banco.
- `GET /api/health/ready` verifica conexão PostgreSQL e presença das tabelas de autenticação, cotas e versões de planilha. Retorna `200` com `{"status":"ready"}` quando está pronto; falhas retornam `503` com estado indisponível.
- O `Dockerfile` já configura health check para `/api/health/ready` (intervalo 30s, timeout 5s, início 15s, 3 tentativas). Use readiness como condição de liberação do tráfego; liveness serve para indicar que o processo HTTP responde.
- Após deploy ou preparação do banco, confirme health do contêiner no EasyPanel e consulte ambas as rotas pelo domínio interno. Um `200` em `/api/health` sozinho não autoriza o piloto.

## 6. Administrador inicial e acesso

O cadastro público está desabilitado. A criação inicial usa `scripts/create-admin.ts`, que requer `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD`; a senha deve conter entre 12 e 128 caracteres. Aplique o controle de rede antes de criar a conta.

O README documenta este comando para um ambiente que carrega `.env.local`:

```sh
node --env-file=.env.local --import tsx scripts/create-admin.ts
```

Em produção, execute de estação/runner administrativo confiável com dependências do projeto e `DATABASE_URL`, `BETTER_AUTH_URL` e `BETTER_AUTH_SECRET` apontando para a implantação. Passe as credenciais temporárias pelo mecanismo seguro disponível, não pela linha de comando ou histórico do shell. Depois da execução, remova `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` do ambiente e confirme o acesso ao painel de administração. A aplicação permite login para salvar/abrir versões; o editor DEMO permanece acessível sem login, por isso a restrição de rede continua necessária.

## 7. Backup e ensaio de restauração PostgreSQL

O repositório não inclui rotina de backup, retenção ou restauração para produção. Configure backup automatizado no serviço PostgreSQL ou em processo operacional aprovado, armazene cópias criptografadas fora do volume/host da aplicação e teste restauração antes do piloto. Os comandos abaixo são exemplos padrão PostgreSQL, não scripts incluídos no repositório; execute em host administrativo confiável com `pg_dump`, `pg_restore` e `psql` compatíveis com o servidor. Use `.pgpass` com permissões restritas ou mecanismo equivalente para credenciais, sem colocá-las na linha de comando.

Backup custom-format, usando uma URL obtida de forma segura:

```sh
pg_dump --format=custom --no-owner --file=repactuagov-piloto.dump "$DATABASE_URL"
```

Guarde o artefato em localização protegida, registre horário/commit e confirme que o arquivo não está vazio e que `pg_restore --list repactuagov-piloto.dump` consegue listar seu conteúdo. A listagem não prova que a restauração funciona.

Ensaio em banco descartável vazio (substitua os valores de conexão de acordo com seu ambiente; não use o banco de produção):

```sh
createdb --maintenance-db="$RESTORE_ADMIN_URL" "$RESTORE_DB_NAME"
pg_restore --exit-on-error --no-owner --dbname="$RESTORE_DATABASE_URL" repactuagov-piloto.dump
psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM plan_documents;'
```

`RESTORE_ADMIN_URL`, `RESTORE_DB_NAME` e `RESTORE_DATABASE_URL` acima são placeholders do roteiro, não variáveis reconhecidas pelo aplicativo. Forneça os valores localmente, sem os adicionar ao `.env` da aplicação. Confirme tabelas e registros esperados no clone, execute `/api/health/ready` apontando uma instância de ensaio para ele e valide login, listagem/abertura de planilhas e consistência de amostras. Defina e registre a retenção e os objetivos de recuperação antes de receber dados relevantes; esses objetivos ainda não são configurados pelo repositório.

Restauração de produção exige janela de manutenção, decisão do responsável, preservação do backup atual e avaliação das gravações que serão perdidas. Restaure primeiro em um banco separado e confira os dados; não sobrescreva o banco ativo como teste.

## 8. Custo e limite de IA

O código define limite diário padrão de **100 consultas por usuário autenticado** e limite anônimo de **100 por endereço/rede**, com contador compartilhado no PostgreSQL. Sem cabeçalho de IP confiável configurado, usuários anônimos compartilham uma única cota. O contador limita quantidade, não gasto monetário; não existe neste repositório teto financeiro por provedor, alerta de orçamento ou estimador de custo.

- Habilite apenas as chaves necessárias e acompanhe consumo, limites e cobrança nos painéis dos próprios provedores.
- Comece com grupo pequeno, monitore logs e consumo desde o primeiro dia, e remova a chave do ambiente se houver uso inesperado.
- Trate os nomes de modelos do `.env.example` como exemplos configuráveis; confirme disponibilidade, preço e política de retenção diretamente com o provedor antes de habilitar.
- Evite registrar chaves, prompts com dados pessoais ou credenciais nos logs e exemplos de suporte. Não envie documentos reais/sigilosos durante o piloto sem avaliação institucional de dados e do provedor.

## 9. Liberação, acompanhamento e rollback da aplicação

Antes de liberar o acesso interno, confira a lista:

- [ ] URL HTTPS interna e restrição de rede testadas por usuário autorizado e por origem não autorizada.
- [ ] `DATABASE_URL`, `BETTER_AUTH_URL` e `BETTER_AUTH_SECRET` configuradas; segredo com pelo menos 32 caracteres.
- [ ] Backup produzido e restauração ensaiada em banco separado.
- [ ] Preparação de schema revisada para o commit implantado e `/api/health/ready` retorna 200.
- [ ] Administrador criado; variáveis temporárias de criação removidas.
- [ ] Política de chaves de IA e acompanhamento de cobrança definidos; ausência de autenticação obrigatória em edição DEMO comunicada aos participantes.
- [ ] Aviso DEMO visível e participantes orientados a não usar resultados como decisão oficial.

Para interromper uma versão problemática, retire ou restrinja o tráfego no EasyPanel/proxy e mantenha o banco preservado. Em seguida, retorne o serviço à imagem/commit anterior conhecido pelo mecanismo de release do EasyPanel, sem alterar o schema automaticamente. Confira liveness, readiness, autenticação e leitura de planilhas antes de reabrir o acesso.

Se a versão nova tiver alterado schema ou gravado dados incompatíveis, não faça apenas rollback de código: mantenha o acesso fechado, avalie compatibilidade e restaure o backup verificado em ambiente separado. Só substitua o banco ativo após aprovação operacional, considerando explicitamente a perda de dados posteriores ao backup. Registre commit de origem/destino, horários, impacto e resultado da validação. O repositório não fornece comando próprio de rollback de aplicação ou schema.
