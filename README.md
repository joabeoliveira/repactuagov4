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

Simples Nacional Anexo IV e desoneração/CPRB podem ser selecionados na demonstração. O perfil do Simples recebe uma alíquota agregada de DAS informada pelo usuário; CPRB e reoneração da folha usam campos editáveis. Esses modelos não substituem apuração tributária e não resolvem todas as condições de vigência, atividade ou município.

### Simulação orientativa de transição CBS/IBS

Na área Apoio contratual, **Revisão Tributária CBS/IBS** permite comparar o preço atual com um cenário pós-transição sem alterar o cálculo base. A alíquota alvo inicia em 6,3% como premissa editável, não como alíquota legal vigente. A simulação mantém o ISS e os demais componentes tributários modelados, aplica a alíquota alvo sobre a base antes dos tributos, permite incluir CBS/IBS na base do ISS e limita os créditos estimados ao tributo projetado.

Elegibilidade e crédito efetivo de insumos são percentuais agregados sobre o Módulo 5; o sistema não classifica automaticamente itens nem reconhece créditos. No Simples sem opção híbrida, a simulação mantém a carga atual. No cenário híbrido, informe a carga efetiva dos demais tributos do Simples que pretende manter. A carga e os créditos precisam ser conferidos com documentos fiscais e apuração do contratado; alertas não bloqueiam o fluxo nem determinam reequilíbrio. As opções ficam na sessão atual e são incluídas na aba **Revisão Tributária** da exportação XLSX quando a simulação está ativada.

A área **Recomposição de custos — Repactuação** oferece simulação por salário, benefícios, índice geral e índices específicos por posto, com memória mensal e retroativa. Reajuste em sentido estrito e Reequilíbrio/Revisão possuem simuladores próprios, inclusive para itens do regime Sem DEMO. **Apoio contratual** concentra Revisão CBS/IBS, Renovação e Conta-Depósito Vinculada. Os ajustes ficam na sessão, fora do `PlanSnapshot`, e são recalculados pelo servidor na exportação.
## Cobertura dos postos

No Passo 2, informe a quantidade de postos e quantos profissionais atendem ou se revezam em cada um. A interface multiplica os dois valores e mostra os profissionais equivalentes considerados pelo motor; por exemplo, 10 postos com um diarista por posto resultam em 10 profissionais equivalentes.

Ao alterar a escala, a interface sugere 1 profissional por posto nas jornadas de 40h ou 44h, 2 na escala 12x36 com atendimento diário e 4 no posto 24h com revezamento 12x36. A escala personalizada não recebe sugestão automática. Esses valores são demonstrativos, não incluem necessariamente substituições e devem ser ajustados à contratação. Um fator alterado manualmente é preservado em mudanças posteriores de escala.

## Insumos no cenário DEMO

O Passo 3 organiza o preenchimento em abas de Materiais, Uniformes, EPIs, Vale-transporte e Vale-alimentação. Materiais de consumo usam quantidade mensal e preço unitário. Equipamentos usam quantidade, preço e vida útil estimada; valor residual não é solicitado e fica zerado na interface. Uniformes e EPIs usam quantidade, preço e intervalo de reposição. Unidade, especificação, fonte e alocação complementam o cadastro; tamanho/grade e dados do CA podem ser informados quando úteis.

No Módulo 5, materiais são calculados por quantidade mensal × preço unitário; equipamentos por quantidade × preço ÷ vida útil; uniformes e EPIs por quantidade × preço ÷ intervalo de reposição. Os valores residuais antigos continuam aceitos em snapshots e exportações para compatibilidade, mas não são solicitados na interface; só afetam equipamentos e categorias antigas que não identificam o tipo do item. Vale-transporte e vale-alimentação editam os benefícios por posto já usados pelo Módulo 2.3; o trajeto e a referência de CCT/acordo são descritivos. As alterações ficam na sessão até o usuário salvar explicitamente uma planilha ou nova versão. CCTs cadastradas são somente metadados associados ao snapshot, ainda sem catálogo homologado.

Escolha a alocação por empregado (quantidade de postos × fator de cobertura), por posto (quantidade de postos) ou global. No rateio global, selecione os postos elegíveis: o peso é a quantidade de postos × fator de cobertura, sem exclusões automáticas. O total mensal é distribuído proporcionalmente, com os centavos restantes atribuídos aos maiores restos, respeitando a ordem dos postos em empates. A memória mostra os valores por posto antes de custos indiretos, lucro e tributos. Informe também a fonte, data e fundamento da alocação; a ausência de fonte gera alerta.

Os valores de insumos são mensalizados e arredondados por item; a parcela de custos indiretos, lucro e tributos é calculada sobre o valor alocado a cada grupo de postos. Os valores por empregado são aproximações quando um rateio não pode ser representado em centavos por empregado. Critérios e arredondamentos são demonstrativos e devem ser conferidos contra o edital e homologados por especialista.

### Pesquisa de insumos com IA

Nas abas de materiais, uniformes e EPIs, usuários autenticados podem consultar registros de preços do Compras.gov.br/PNCP. Valor, data, unidade e link vêm do registro público estruturado; o tipo do preço distingue valor homologado de estimado. Se não houver registro do PNCP, a DeepSeek pode gerar estimativas preliminares com base no conhecimento geral do modelo, sem pesquisa web. A interface apresenta um valor sugerido e uma faixa, identificados como hipóteses que podem estar erradas ou desatualizadas; não são cotações observadas, preço atual verificado nem recomendação legal. O usuário deve aprofundar a pesquisa antes de usar.

Ao adicionar uma estimativa da IA, a planilha recebe o preço orientativo, mas fonte e data ficam vazias para indicar que precisam ser pesquisadas. A ajuda contextual para preencher campos é um fluxo separado.

As consultas são enviadas ao Compras.gov.br e, quando configurada, a consulta sem dados pessoais/sigilosos também à DeepSeek. Não inclua credenciais. A DeepSeek não recebe resultados do PNCP para produzir esse preço: sua resposta se baseia no conhecimento geral do modelo. Se registros do PNCP existirem, a DeepSeek pode fornecer referências separadas para consulta manual, sem usá-las na estimativa. Preços públicos também não são automaticamente atuais de mercado nem constituem pesquisa homologada.
Itens pesquisados são adicionados apenas mediante seleção. Quantidade, vida útil, alocação e fonte devem ser revisadas; a data informada pela fonte é armazenada separadamente da data em que a pessoa conferiu a referência. Sem login, o limite é de 30 consultas diárias por endereço de rede, no horário de São Paulo; usuários autenticados usam a cota da conta, ajustável pelo administrador em **Configurações → Usuários e limites**. Cada solicitação válida consome uma consulta mesmo se os provedores falharem, e uma solicitação pode acionar mais de um provedor. Configure também limites de gastos em cada provedor.

O adaptador consulta o endpoint público de itens de contratações PNCP, que fornece descrição, unidade e valores. A API não oferece filtro textual livre; o servidor analisa até cinco páginas distribuídas ao longo da janela recente de 365 dias e filtra os termos localmente. Por isso, a busca pode não encontrar todo registro compatível. Sem correspondência PNCP, a DeepSeek gera uma estimativa orientativa diretamente do conhecimento geral do modelo, sem alegar pesquisa ou fonte. A resposta estruturada é validada pelo servidor; resultados fora da categoria, com valores inválidos ou faixa incoerente são descartados. Essa estimativa não foi validada contra preços atuais e exige pesquisa posterior.

As candidatas pendentes incluem BA000020/2025, TO000012/2026 e TO000036/2026. Para o cenário informado de limpeza e conservação em Feira de Santana, BA000020/2025 apresenta correspondência inicial de território e categoria durante 01/01/2025–31/12/2026; isso não equivale a homologação. O extrato não lista aditivo e, em 13/12/2026, não foi localizado sucessor registrado para 2027; o SEAC-BA publicou AGE para discussão da CCT 2027. TO000012/2026 (vigente até 31/12/2027) cobre limpeza ambiental, exceto limpeza pública/urbana; TO000036/2026 é referência distinta para limpeza pública/urbana, parques, jardins e áreas verdes. Confirme enquadramento sindical e vigência antes de usar. Nenhuma cláusula ou valor dessas referências alimenta automaticamente os cálculos.

### Validação local em 13/12/2026

`npm.cmd run typecheck`, `npm.cmd test` (46 testes) e `npm.cmd run build` passaram nesta rodada. Os 2 testes de integração também passaram em `planilhagov_codex_test_20261213`, banco local isolado; o banco `planilhagov` não foi alterado. A planilha em [`artifacts/planilhagov-demo-2026-12-13.xlsx`](artifacts/planilhagov-demo-2026-12-13.xlsx) foi aberta no LibreOffice em container e convertida em PDF. As abas de posto agora imprimem em duas páginas de largura, repetindo cabeçalho e colunas de identificação; a conferência visual confirmou leitura a 100%, embora a impressão detalhada use mais páginas. Excel não foi validado. Na pesquisa real, a OpenAI respondeu sem citações formais e a DeepSeek expirou após 90 segundos; nenhum preço foi obtido.

## Auditoria orientativa

O Passo 4 apresenta alertas emitidos pelo motor e verificações adicionais de preenchimento; permite registrar justificativas opcionais durante a sessão. Mensagens idênticas são agrupadas; se o cenário mudar, as justificativas devem ser revisadas. Justificativas de alertas ausentes do resultado atual permanecem disponíveis para consulta até o reinício ou fechamento da sessão; elas entram no banco quando o usuário salva explicitamente uma versão.

Esta auditoria é parcial: a ausência de alertas não comprova conformidade, e um cálculo inválido pode impedir a execução de verificações. A visão analítica permite filtrar por posto e consultar a memória de cada rubrica. A exportação XLSX está disponível pelo botão **Baixar Excel**, por meio da rota `POST /api/export/xlsx`; inclui resumo, postos, memória, uma aba por posto e planilhas auxiliares. Totais e derivados já usam fórmulas com valores em cache. Os cabeçalhos, totais e aviso demonstrativo usam a identidade visual do sistema. A impressão das abas de posto repete o cabeçalho e as colunas de identificação em duas páginas de largura. A exportação PDF está disponível, com recursos de PDF/A-2b ainda sem validação em certificador externo. A abertura e o recálculo no Excel permanecem pendentes.

## Biblioteca compartilhada de CCTs

A biblioteca mostra três candidatas incluídas no aplicativo e consulta referências compartilhadas no PostgreSQL. A busca por número, categoria, sindicato ou território é feita no servidor; a UF pode ser filtrada e os resultados são paginados em grupos de 20. A seleção copia os metadados para o rascunho da planilha; salve uma versão para preservá-los na conta. Também é possível cadastrar uma referência somente na planilha, sem login. Usuários autenticados podem compartilhar essas referências com a biblioteca; todas continuam marcadas como pendentes de conferência. O sistema não interpreta cláusulas nem aplica salários ou benefícios automaticamente.

Execute `node --env-file=.env.local --import tsx scripts/prepare-auth.ts` em uma base de dados escolhida antes de usar a biblioteca compartilhada. Se a consulta ao banco falhar, as três candidatas incluídas no aplicativo continuam disponíveis.

## Planilhas salvas e versões

Usuários autenticados podem salvar explicitamente uma planilha e criar novas versões imutáveis no PostgreSQL. A listagem, leitura, gravação e arquivamento lógico são restritos ao proprietário da sessão; versões anteriores são preservadas. Snapshots têm limite de 512 KB. O MVP ainda não implementa isolamento por organização, trilha completa de eventos, autosalvamento nem política de retenção. Rascunhos não salvos continuam apenas na sessão do navegador.

No resumo financeiro, os percentuais aparecem nos itens para os quais o motor informa uma taxa; quando diferem entre postos, são apresentados separadamente. Itens desativados identificam o parâmetro sem apresentá-lo como aplicado. Os percentuais são arredondados apenas para exibição. O valor do Módulo 6 é o preço final e já inclui os módulos 1 a 5.

Nos campos monetários, digite os números incluindo os centavos: `12345` resulta em `R$ 123,45`. Para colar um valor, use o formato brasileiro, como `1.234,56`; a colagem substitui o valor do campo.

## Implantação no EasyPanel

Crie um serviço **App** apontando para a raiz do repositório e selecione o `Dockerfile`. Configure o domínio para a porta interna `3000`; o container escuta em `0.0.0.0` e possui healthcheck em `/api/health`.

Esta versão é um protótipo: sugestões e consultas de IA estão disponíveis sem login. Uma cota leve limita o uso anônimo a 30 consultas por dia por endereço de rede; usuários autenticados continuam sujeitos ao limite configurado para sua conta. Login é necessário apenas para salvar/abrir versões de planilhas. A edição do cenário DEMO não exige login e não é protegida por conta até o salvamento explícito. Os valores são demonstrativos e não homologados.

### Configuração de IA e acesso

Para desenvolvimento local, copie `.env.example` para `.env.local` e substitua `POSTGRES_PASSWORD` e `BETTER_AUTH_SECRET` por valores aleatórios. Suba o banco com `docker compose --env-file .env.local up -d postgres`; aguarde `docker compose --env-file .env.local ps` indicar `healthy`. O banco fica disponível somente em `localhost:54329`. Os scripts Node precisam carregar o arquivo explicitamente: prepare as tabelas com `node --env-file=.env.local --import tsx scripts/prepare-auth.ts`.

As chaves das LLMs ficam em `.env.local` no desenvolvimento (`OPENAI_API_KEY` e `DEEPSEEK_API_KEY`). Gemini não será habilitado nesta fase. Para a implantação, configure apenas as variáveis dos provedores habilitados no painel do serviço App do EasyPanel, em **Environment Variables**, e faça redeploy. Use chaves restritas a esse projeto, configure limites de gasto nos painéis dos provedores e não as coloque em `NEXT_PUBLIC_*`, no navegador, no Git ou no chat. Credenciais específicas do EasyPanel/PostgreSQL externo entram nas variáveis do serviço, junto com `DATABASE_URL`, `BETTER_AUTH_URL` HTTPS e `BETTER_AUTH_SECRET`; não reutilize a senha do banco de desenvolvimento.

Com o banco local saudável, preencha temporariamente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` em `.env.local` e execute `node --env-file=.env.local --import tsx scripts/create-admin.ts`; apague os dois valores do arquivo logo depois. Então execute `node --env-file=.env.local --import tsx --test tests/auth.integration.test.ts` e `npm run dev`. O teste de integração cria usuários temporários no banco configurado, portanto use somente o banco local dedicado. Para testar a pesquisa real, entre com o administrador, cadastre um usuário e configure pelo menos uma chave no `.env.local`; cada solicitação válida pode gerar cobrança.

Configure no ambiente do servidor, sem adicionar segredos ao Git:

- `DATABASE_URL`: conexão PostgreSQL dedicada, com backup e acesso restrito.
- `BETTER_AUTH_URL`: endereço público exato da aplicação; HTTPS é obrigatório em produção.
- `BETTER_AUTH_SECRET`: segredo aleatório de pelo menos 32 caracteres.
- `DEEPSEEK_API_KEY`: opcional; habilita estimativas orientativas quando o PNCP não retorna itens e referências separadas quando retorna registros. As estimativas usam o conhecimento geral do modelo, não pesquisa web, e não incluem fonte/data. A consulta estruturada Compras.gov.br/PNCP não exige chave. Gemini está desativado para este fluxo.

Com as dependências de desenvolvimento instaladas e o banco escolhido explicitamente, execute `node --env-file=.env.local --import tsx scripts/prepare-auth.ts` para preparar as tabelas. Para criar o primeiro administrador, preencha temporariamente `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` em `.env.local` e execute `node --env-file=.env.local --import tsx scripts/create-admin.ts`; use uma senha forte de pelo menos 12 caracteres e remova os dois valores do arquivo logo depois. Esses comandos devem ser executados em ambiente administrativo confiável com acesso ao banco, não no navegador. Administradores cadastram usuários, redefinem senhas e ajustam limites em **Configurações → Usuários e limites**.

Para validar a integração com PostgreSQL isolado, execute `node --env-file=.env.local --import tsx --test tests/auth.integration.test.ts`. O limite de tentativas de login usa um contador compartilhado quando não há IP confiável configurado; em implantação pública, configure proteção de tráfego no proxy e limites de gastos nos provedores. Valide autenticação, infraestrutura, custos e fontes antes de liberar o serviço publicamente. Não compartilhe chaves por chat.
