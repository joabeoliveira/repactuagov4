# PlanilhaGov

Aplicação demonstrativa para elaboração de planilhas de custos e formação de preços. A interface Next.js usa o motor TypeScript existente para o cenário DEMO.

## Requisitos

- Node.js 26
- npm 11

## Desenvolvimento e validação

```bash
npm ci
npm run dev
```

O servidor local fica disponível em `http://localhost:3000`. Os comandos de validação são:

```bash
npm run typecheck
npm test
npm run build
npm start
```

## Perfil tributário na demonstração

O Lucro Presumido inicia com PIS de 0,65% e COFINS de 3%, referências do regime cumulativo. No Lucro Real, a tela inicia com as alíquotas nominais de 1,65% e 7,60%, sem considerar créditos; substitua-as pelas alíquotas efetivas do cenário. Os percentuais são editáveis, demonstrativos e não homologados; não são aplicáveis automaticamente a toda contratação. Os valores editados são mantidos ao alternar entre esses perfis durante a sessão.

Simples Nacional Anexo IV e desoneração/CPRB são exibidos como indisponíveis: seus cálculos específicos ainda não foram implementados. A tributação também depende de vigência, atividade, município e outras condições não resolvidas pela demonstração.

## Cobertura dos postos

No Passo 2, informe a quantidade de postos e quantos profissionais atendem ou se revezam em cada um. A interface multiplica os dois valores e mostra os profissionais equivalentes considerados pelo motor; por exemplo, 10 postos com um diarista por posto resultam em 10 profissionais equivalentes.

Ao alterar a escala, a interface sugere 1 profissional por posto nas jornadas de 40h ou 44h, 2 na escala 12x36 com atendimento diário e 4 no posto 24h com revezamento 12x36. A escala personalizada não recebe sugestão automática. Esses valores são demonstrativos, não incluem necessariamente substituições e devem ser ajustados à contratação. Um fator alterado manualmente é preservado em mudanças posteriores de escala.

## Insumos no cenário DEMO

O Passo 3 cadastra uniformes e EPIs, materiais e equipamentos. O custo mensal de cada item é a quantidade multiplicada pela diferença entre valor unitário e residual, dividida pela vida útil em meses. Se o valor residual superar o preço, a diferença é limitada a zero e um alerta é exibido.

Escolha a alocação por empregado (quantidade de postos × fator de cobertura), por posto (quantidade de postos) ou global. No rateio global, selecione os postos elegíveis: o peso é a quantidade de postos × fator de cobertura, sem exclusões automáticas. O total mensal é distribuído proporcionalmente, com os centavos restantes atribuídos aos maiores restos, respeitando a ordem dos postos em empates. A memória mostra os valores por posto antes de custos indiretos, lucro e tributos. Informe também a fonte, data e fundamento da alocação; a ausência de fonte gera alerta.

Os valores de insumos são mensalizados e arredondados por item; a parcela de custos indiretos, lucro e tributos é calculada sobre o valor alocado a cada grupo de postos. Os valores por empregado são aproximações quando um rateio não pode ser representado em centavos por empregado. Critérios e arredondamentos são demonstrativos e devem ser conferidos contra o edital e homologados por especialista.

### Pesquisa de insumos com IA

No Passo 3, usuários cadastrados podem pesquisar sugestões com fonte e data informadas pela IA. A consulta é enviada ao provedor externo: não inclua dados pessoais, sigilosos ou credenciais. A aplicação tenta OpenAI, DeepSeek e Gemini, nessa ordem, quando as respectivas chaves estão configuradas. Somente resultados que contêm uma URL citada e data válida são apresentados; isso **não comprova** que o preço ou a data correspondem à fonte. Abra a fonte e confira o produto, a unidade, a data e o preço. Não se trata de pesquisa de preços homologada.

Itens são adicionados apenas mediante seleção. Quantidade, vida útil, alocação e data de pesquisa devem ser revisadas; a data da fonte não é automaticamente registrada como data da pesquisa. O limite padrão é de 30 consultas diárias por usuário, no horário de São Paulo; o administrador pode alterá-lo. Cada solicitação válida consome uma consulta mesmo se os provedores falharem, e uma solicitação pode acionar mais de um provedor. Configure também limites de gastos em cada provedor.

## Auditoria orientativa

O Passo 4 apresenta os alertas já emitidos pelo motor e permite registrar justificativas opcionais durante a sessão. Mensagens idênticas são agrupadas; se o cenário mudar, as justificativas devem ser revisadas. Justificativas de alertas ausentes do resultado atual permanecem disponíveis para consulta até o reinício ou fechamento da sessão.

Esta auditoria é parcial: a ausência de alertas não comprova conformidade, e um cálculo inválido pode impedir a execução de verificações. A visão analítica e as exportações ainda não estão disponíveis.

No resumo financeiro, os percentuais aparecem nos itens para os quais o motor informa uma taxa; quando diferem entre postos, são apresentados separadamente. Itens desativados identificam o parâmetro sem apresentá-lo como aplicado. Os percentuais são arredondados apenas para exibição. O valor do Módulo 6 é o preço final e já inclui os módulos 1 a 5.

Nos campos monetários, digite os números incluindo os centavos: `12345` resulta em `R$ 123,45`. Para colar um valor, use o formato brasileiro, como `1.234,56`; a colagem substitui o valor do campo.

## Implantação no EasyPanel

Crie um serviço **App** apontando para a raiz do repositório e selecione o `Dockerfile`. Configure o domínio para a porta interna `3000`; o container escuta em `0.0.0.0` e possui healthcheck em `/api/health`.

Esta versão é um protótipo: as planilhas não são persistidas e desaparecem ao recarregar ou fechar a página. A autenticação protege apenas a pesquisa de IA e sua administração; não protege o restante da aplicação. Os valores são demonstrativos e não homologados.

### Configuração de IA e acesso

Para desenvolvimento local, copie `.env.example` para `.env.local` e substitua `POSTGRES_PASSWORD` e `BETTER_AUTH_SECRET` por valores aleatórios. Suba o banco com `docker compose --env-file .env.local up -d postgres`; aguarde `docker compose --env-file .env.local ps` indicar `healthy`. O banco fica disponível somente em `localhost:54329`. Os scripts Node precisam carregar o arquivo explicitamente: prepare as tabelas com `node --env-file=.env.local --import tsx scripts/prepare-auth.ts`.

As chaves das LLMs ficam em `.env.local` no desenvolvimento (`OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`). Para a implantação, configure as mesmas variáveis no painel do serviço App do EasyPanel, em **Environment Variables**, e faça redeploy. Use chaves restritas a esse projeto, configure limites de gasto nos painéis dos provedores e não as coloque em `NEXT_PUBLIC_*`, no navegador, no Git ou no chat. Credenciais específicas do EasyPanel/PostgreSQL externo entram nas variáveis do serviço, junto com `DATABASE_URL`, `BETTER_AUTH_URL` HTTPS e `BETTER_AUTH_SECRET`; não reutilize a senha do banco de desenvolvimento.

Com o banco local saudável, preencha temporariamente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` em `.env.local` e execute `node --env-file=.env.local --import tsx scripts/create-admin.ts`; apague os dois valores do arquivo logo depois. Então execute `node --env-file=.env.local --import tsx --test tests/auth.integration.test.ts` e `npm run dev`. O teste de integração cria usuários temporários no banco configurado, portanto use somente o banco local dedicado. Para testar a pesquisa real, entre com o administrador, cadastre um usuário e configure pelo menos uma chave no `.env.local`; cada solicitação válida pode gerar cobrança.

Configure no ambiente do servidor, sem adicionar segredos ao Git:

- `DATABASE_URL`: conexão PostgreSQL dedicada, com backup e acesso restrito.
- `BETTER_AUTH_URL`: endereço público exato da aplicação; HTTPS é obrigatório em produção.
- `BETTER_AUTH_SECRET`: segredo aleatório de pelo menos 32 caracteres.
- `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`: configure os provedores desejados. Opcionalmente, `OPENAI_MODEL`, `DEEPSEEK_MODEL` e `GEMINI_MODEL` selecionam modelos compatíveis com busca na web.

Com as dependências de desenvolvimento instaladas e o banco escolhido explicitamente, execute `node --env-file=.env.local --import tsx scripts/prepare-auth.ts` para preparar as tabelas. Para criar o primeiro administrador, preencha temporariamente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` em `.env.local` e execute `node --env-file=.env.local --import tsx scripts/create-admin.ts`; use uma senha forte de pelo menos 12 caracteres e remova os dois valores do arquivo logo depois. Esses comandos devem ser executados em ambiente administrativo confiável com acesso ao banco, não no navegador. Usuários são cadastrados e suas senhas redefinidas pelo administrador na tela de insumos.

Para validar a integração com PostgreSQL isolado, execute `node --env-file=.env.local --import tsx --test tests/auth.integration.test.ts`. O limite de tentativas de login usa um contador compartilhado quando não há IP confiável configurado; em implantação pública, configure proteção de tráfego no proxy e limites de gastos nos provedores. Valide autenticação, infraestrutura, custos e fontes antes de liberar o serviço publicamente. Não compartilhe chaves por chat.
