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

Os testes de integração que escrevem no PostgreSQL são executados separadamente com `npm run test:integration`. Configure `DATABASE_URL` para uma base local descartável cujo nome inclua `test`, `BETTER_AUTH_URL` e `BETTER_AUTH_SECRET`, e prepare as tabelas com `node --env-file=.env.local --import tsx scripts/prepare-auth.ts` depois de substituir temporariamente `DATABASE_URL` pela conexão isolada. Os testes recusam conexões a hosts remotos ou bancos sem `test` no nome; não aponte `DATABASE_URL` para produção ou para a base de desenvolvimento. O comando de integração usa `NODE_ENV=test` para tornar repetíveis os testes de autenticação; essa configuração só vale durante os testes.

## Perfil tributário na demonstração

O Lucro Presumido inicia com PIS de 0,65% e COFINS de 3%, referências do regime cumulativo. No Lucro Real, a tela inicia com as alíquotas nominais de 1,65% e 7,60%, sem considerar créditos; substitua-as pelas alíquotas efetivas do cenário. Os percentuais são editáveis, demonstrativos e não homologados; não são aplicáveis automaticamente a toda contratação. Os valores editados são mantidos ao alternar entre esses perfis durante a sessão.

Simples Nacional Anexo IV e desoneração/CPRB são exibidos como indisponíveis: seus cálculos específicos ainda não foram implementados. A tributação também depende de vigência, atividade, município e outras condições não resolvidas pela demonstração.

## Cobertura dos postos

No Passo 2, informe a quantidade de postos e quantos profissionais atendem ou se revezam em cada um. A interface multiplica os dois valores e mostra os profissionais equivalentes considerados pelo motor; por exemplo, 10 postos com um diarista por posto resultam em 10 profissionais equivalentes.

Ao alterar a escala, a interface sugere 1 profissional por posto nas jornadas de 40h ou 44h, 2 na escala 12x36 com atendimento diário e 4 no posto 24h com revezamento 12x36. A escala personalizada não recebe sugestão automática. Esses valores são demonstrativos, não incluem necessariamente substituições e devem ser ajustados à contratação. Um fator alterado manualmente é preservado em mudanças posteriores de escala.

## Insumos no cenário DEMO

O Passo 3 organiza o preenchimento em abas de Materiais, Uniformes, EPIs, Vale-transporte e Vale-alimentação. Materiais, uniformes e EPIs registram unidade, quantidade, preço, valor residual, vida útil, referência e alocação; uniformes também anotam grade e reposição, e EPIs podem registrar CA e validade informada. Esses campos adicionais são descritivos e não alteram as fórmulas do motor.

O custo mensal de cada item do Módulo 5 é a quantidade multiplicada pela diferença entre valor unitário e residual, dividida pela vida útil em meses. Se o valor residual superar o preço, a diferença é limitada a zero e um alerta é exibido. Vale-transporte e vale-alimentação editam os benefícios por posto já usados pelo Módulo 2.3; o trajeto e a referência de CCT/acordo são descritivos. As alterações ficam na sessão até o usuário salvar explicitamente uma planilha ou nova versão. CCTs cadastradas são somente metadados associados ao snapshot, ainda sem catálogo homologado.

Escolha a alocação por empregado (quantidade de postos × fator de cobertura), por posto (quantidade de postos) ou global. No rateio global, selecione os postos elegíveis: o peso é a quantidade de postos × fator de cobertura, sem exclusões automáticas. O total mensal é distribuído proporcionalmente, com os centavos restantes atribuídos aos maiores restos, respeitando a ordem dos postos em empates. A memória mostra os valores por posto antes de custos indiretos, lucro e tributos. Informe também a fonte, data e fundamento da alocação; a ausência de fonte gera alerta.

Os valores de insumos são mensalizados e arredondados por item; a parcela de custos indiretos, lucro e tributos é calculada sobre o valor alocado a cada grupo de postos. Os valores por empregado são aproximações quando um rateio não pode ser representado em centavos por empregado. Critérios e arredondamentos são demonstrativos e devem ser conferidos contra o edital e homologados por especialista.

### Pesquisa de insumos com IA

Nas abas de materiais, uniformes e EPIs, usuários cadastrados podem pesquisar preços com fontes e datas informadas pela IA. Separadamente, cada item ou posto pode pedir ajuda contextual para preencher campos. A IA não propõe valores monetários sem fonte na assistência contextual; para vale-transporte e alimentação, orienta a conferir tarifa, CCT, acordo ou regra aplicável. Sugestões de texto, quantidade ou intervalo são demonstrativas e só entram no formulário após aceite explícito; é possível aceitar cada sugestão, aceitar as aplicáveis em conjunto ou gerar outra rodada.

As consultas são enviadas ao provedor externo: não inclua dados pessoais, sigilosos ou credenciais. Nesta etapa, somente OpenAI e DeepSeek estão habilitados; Gemini está intencionalmente desativado. Somente resultados de pesquisa de preços que contêm uma URL citada e data válida são apresentados; isso **não comprova** que o preço ou a data correspondem à fonte. Abra a fonte e confira o produto, a unidade, a data e o preço. Não se trata de pesquisa de preços homologada. A ajuda contextual para preencher campos é um fluxo separado da pesquisa de preços.

Itens pesquisados são adicionados apenas mediante seleção. Quantidade, vida útil, alocação e fonte devem ser revisadas; a data informada pela fonte é armazenada separadamente da data em que a pessoa conferiu a referência. O limite padrão é de 30 consultas diárias por usuário, no horário de São Paulo; o administrador pode alterá-lo em **Configurações → Usuários e limites**. Cada solicitação válida consome uma consulta mesmo se os provedores falharem, e uma solicitação pode acionar mais de um provedor. Configure também limites de gastos em cada provedor.

Em 13/12/2026, a chamada dentro do sandbox falhou com `EACCES`. Em uma repetição controlada, a OpenAI respondeu, mas sem sugestões com citações formais; a DeepSeek expirou após 90 segundos. Nenhum preço foi retornado. Os testes locais aprovam apenas o tratamento de respostas simuladas e não comprovam resultados reais.

As CCTs BA000020/2025 e TO000012/2026 são candidatas pendentes. O extrato BA000020/2025 não lista aditivo vinculado e termina em 31/12/2026; confira o instrumento sucessor para contratos em 2027 e confirme o município. A TO000012/2026 (vigente até 31/12/2027) cobre limpeza ambiental, exceto limpeza pública/urbana; para estas atividades há instrumento distinto, TO000036/2026 (MR012418/2026). Confirme o enquadramento da atividade antes de usar. Nenhuma cláusula ou valor dessas referências alimenta automaticamente os cálculos.

### Validação local em 13/12/2026

`npm.cmd run typecheck`, `npm.cmd test` (38 testes) e `npm.cmd run build` passaram. Os 2 testes de integração também passaram em `planilhagov_codex_test_20261213`, banco local isolado; o banco `planilhagov` não foi alterado. A planilha de demonstração em [`artifacts/planilhagov-demo-2026-12-13.xlsx`](artifacts/planilhagov-demo-2026-12-13.xlsx) foi aberta no LibreOffice em container e convertida em PDF: as 8 abas foram renderizadas e conferidas visualmente. A página de rubricas fica densa e com fonte pequena na impressão paisagem; Excel não foi validado. Na pesquisa real, a OpenAI respondeu sem citações formais e a DeepSeek expirou após 90 segundos; nenhum preço foi obtido.

## Auditoria orientativa

O Passo 4 apresenta alertas emitidos pelo motor e verificações adicionais de preenchimento; permite registrar justificativas opcionais durante a sessão. Mensagens idênticas são agrupadas; se o cenário mudar, as justificativas devem ser revisadas. Justificativas de alertas ausentes do resultado atual permanecem disponíveis para consulta até o reinício ou fechamento da sessão; elas entram no banco quando o usuário salva explicitamente uma versão.

Esta auditoria é parcial: a ausência de alertas não comprova conformidade, e um cálculo inválido pode impedir a execução de verificações. A visão analítica permanece pendente. A exportação XLSX está disponível pelo botão **Baixar Excel**, por meio da rota `POST /api/export/xlsx`; inclui resumo, postos, memória, uma aba por posto e planilhas auxiliares estáticas, sem fórmulas Excel. Os cabeçalhos, totais e aviso demonstrativo usam a identidade visual do sistema. É uma entrega parcial frente ao RF09; a abertura visual em Excel/LibreOffice e PDF/A ainda estão pendentes.

## Planilhas salvas e versões

Usuários autenticados podem salvar explicitamente uma planilha e criar novas versões imutáveis no PostgreSQL. A listagem, leitura, gravação e arquivamento lógico são restritos ao proprietário da sessão; versões anteriores são preservadas. Snapshots têm limite de 512 KB. O MVP ainda não implementa isolamento por organização, trilha completa de eventos, autosalvamento nem política de retenção. Rascunhos não salvos continuam apenas na sessão do navegador.

No resumo financeiro, os percentuais aparecem nos itens para os quais o motor informa uma taxa; quando diferem entre postos, são apresentados separadamente. Itens desativados identificam o parâmetro sem apresentá-lo como aplicado. Os percentuais são arredondados apenas para exibição. O valor do Módulo 6 é o preço final e já inclui os módulos 1 a 5.

Nos campos monetários, digite os números incluindo os centavos: `12345` resulta em `R$ 123,45`. Para colar um valor, use o formato brasileiro, como `1.234,56`; a colagem substitui o valor do campo.

## Implantação no EasyPanel

Crie um serviço **App** apontando para a raiz do repositório e selecione o `Dockerfile`. Configure o domínio para a porta interna `3000`; o container escuta em `0.0.0.0` e possui healthcheck em `/api/health`.

Esta versão é um protótipo: a autenticação é necessária para recursos de IA e para salvar/abrir versões de planilhas. A edição do cenário DEMO não exige login e não é protegida por conta até o salvamento explícito. Os valores são demonstrativos e não homologados.

### Configuração de IA e acesso

Para desenvolvimento local, copie `.env.example` para `.env.local` e substitua `POSTGRES_PASSWORD` e `BETTER_AUTH_SECRET` por valores aleatórios. Suba o banco com `docker compose --env-file .env.local up -d postgres`; aguarde `docker compose --env-file .env.local ps` indicar `healthy`. O banco fica disponível somente em `localhost:54329`. Os scripts Node precisam carregar o arquivo explicitamente: prepare as tabelas com `node --env-file=.env.local --import tsx scripts/prepare-auth.ts`.

As chaves das LLMs ficam em `.env.local` no desenvolvimento (`OPENAI_API_KEY` e `DEEPSEEK_API_KEY`). Gemini não será habilitado nesta fase. Para a implantação, configure apenas as variáveis dos provedores habilitados no painel do serviço App do EasyPanel, em **Environment Variables**, e faça redeploy. Use chaves restritas a esse projeto, configure limites de gasto nos painéis dos provedores e não as coloque em `NEXT_PUBLIC_*`, no navegador, no Git ou no chat. Credenciais específicas do EasyPanel/PostgreSQL externo entram nas variáveis do serviço, junto com `DATABASE_URL`, `BETTER_AUTH_URL` HTTPS e `BETTER_AUTH_SECRET`; não reutilize a senha do banco de desenvolvimento.

Com o banco local saudável, preencha temporariamente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` em `.env.local` e execute `node --env-file=.env.local --import tsx scripts/create-admin.ts`; apague os dois valores do arquivo logo depois. Então execute `node --env-file=.env.local --import tsx --test tests/auth.integration.test.ts` e `npm run dev`. O teste de integração cria usuários temporários no banco configurado, portanto use somente o banco local dedicado. Para testar a pesquisa real, entre com o administrador, cadastre um usuário e configure pelo menos uma chave no `.env.local`; cada solicitação válida pode gerar cobrança.

Configure no ambiente do servidor, sem adicionar segredos ao Git:

- `DATABASE_URL`: conexão PostgreSQL dedicada, com backup e acesso restrito.
- `BETTER_AUTH_URL`: endereço público exato da aplicação; HTTPS é obrigatório em produção.
- `BETTER_AUTH_SECRET`: segredo aleatório de pelo menos 32 caracteres.
- `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`: provedores considerados nesta fase. Opcionalmente, `OPENAI_MODEL` e `DEEPSEEK_MODEL` selecionam modelos compatíveis com busca na web. Gemini está desativado.

Com as dependências de desenvolvimento instaladas e o banco escolhido explicitamente, execute `node --env-file=.env.local --import tsx scripts/prepare-auth.ts` para preparar as tabelas. Para criar o primeiro administrador, preencha temporariamente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` em `.env.local` e execute `node --env-file=.env.local --import tsx scripts/create-admin.ts`; use uma senha forte de pelo menos 12 caracteres e remova os dois valores do arquivo logo depois. Esses comandos devem ser executados em ambiente administrativo confiável com acesso ao banco, não no navegador. Administradores cadastram usuários, redefinem senhas e ajustam limites em **Configurações → Usuários e limites**.

Para validar a integração com PostgreSQL isolado, execute `node --env-file=.env.local --import tsx --test tests/auth.integration.test.ts`. O limite de tentativas de login usa um contador compartilhado quando não há IP confiável configurado; em implantação pública, configure proteção de tráfego no proxy e limites de gastos nos provedores. Valide autenticação, infraestrutura, custos e fontes antes de liberar o serviço publicamente. Não compartilhe chaves por chat.
