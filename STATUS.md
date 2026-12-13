# PlanilhaGov — Status do Projeto

Última atualização: 2026-12-13
Branch: `main`

## Validação desta rodada (13/12/2026)

- ✅ `npm.cmd run typecheck`, `npm.cmd test` (38 testes) e `npm.cmd run build` concluíram com sucesso em Node 26.13.1/npm 11.4.1. A falta de memória descrita anteriormente não se reproduziu; os comandos foram executados separadamente, sem encerrar processos Node alheios.
- ✅ Os extratos BA000020/2025 e TO000012/2026 foram conferidos no Mediador. A BA lista os 17 municípios cadastrados, não mostra aditivo vinculado e termina em 31/12/2026; é necessário conferir o sucessor para 2027. A TO000012/2026 vai até 31/12/2027 e cobre limpeza ambiental, exceto limpeza pública/urbana; para estas há instrumento distinto TO000036/2026 (MR012418/2026). O nome patronal foi completado com base no CNPJ 08.573.975/0001-10. As referências permanecem pendentes de enquadramento e não importam cláusulas nem valores.
- ⚠️ A pesquisa real foi tentada sem exibir credenciais. No sandbox, as conexões falharam com `EACCES`. Em uma chamada controlada com acesso ampliado, OpenAI respondeu sem sugestões/citações formais (zero citações) e o fallback DeepSeek expirou em 90 segundos. Nenhum preço foi apresentado; verificar com o provedor/configuração em ambiente de execução autorizado. A documentação atual confirma que o formato da API usado é suportado.
- ✅ LibreOffice abriu o XLSX em container Docker local (sem pull, rede desativada e arquivo montado como somente leitura) e gerou PDF de 8 páginas para as 8 abas. A inspeção visual confirmou azul institucional, aviso demonstrativo, zeros e conteúdo esperado. Na impressão paisagem, a página de rubricas fica densa e com fonte pequena; Excel não foi validado.
- ✅ PostgreSQL local acessível. Foi criado o banco isolado `planilhagov_codex_test_20261213`, sem tocar em `planilhagov`; preparação de autenticação e os 2 testes de integração passaram.

## Resumo

O projeto está na **Fase 2 — Interface inicial em andamento**, com entregas parciais da Fase 3. A aplicação Next.js permite editar parâmetros, postos e insumos DEMO, calcular com o motor e consultar resumo e memória por módulo. A auditoria orientativa inclui verificações parciais e justificativas. Login e administração protegem recursos de IA; PostgreSQL local armazena contas, cotas e versões explícitas de planilhas por usuário. O isolamento por organização e a visão analítica continuam pendentes. O XLSX tem abas individuais por posto e estilo institucional, foi aberto no LibreOffice em container, mas permanece estático e sem fórmulas.

## Legenda

- ✅ Concluído
- 🔄 Em andamento
- ⏳ Pendente
- ⚠️ Bloqueado ou dependente de decisão/homologação

## Estado por fase

| Fase | Escopo | Estado |
|---|---|---|
| Fase 0 | Especificação técnica, modelo de dados e fixtures | ✅ Concluída |
| Fase 1 | Motor TypeScript, Decimal.js, validações e testes | ✅ Base concluída |
| Fase 2 | Interface Next.js, assistente DEMO e PCFP em acordeão | 🔄 Em andamento |
| Fase 3 | Auditoria orientativa, Excel e PDF/A | 🔄 Inicial |
| Fase 4 | Repactuação, reajuste, medições, IMR, conta vinculada e aditivos | ⏳ Pendente |
| Fase 5 | Análise de propostas e exequibilidade | ⏳ Pendente |

## Concluído

### Documentação

- ✅ PRD original versionado em `prd.md`.
- ✅ Especificação do motor em `spec-engine.md`.
- ✅ Modelo de dados e governança em `schema.md`.
- ✅ Fixtures iniciais em `fixtures/`.
- ✅ Este documento de status.
- ✅ Plano técnico com critérios de implantação no EasyPanel.

### Fundação técnica

- ✅ Projeto TypeScript configurado.
- ✅ `decimal.js` integrado.
- ✅ API pública `calculate` criada.
- ✅ Tipos de entrada e saída definidos.
- ✅ Validação de entrada implementada.
- ✅ Resolução de parâmetros por vigência, regime e município.
- ✅ Alertas orientativos não bloqueantes.
- ✅ Memória de cálculo por rubrica.

### Motor de cálculo

- ✅ Módulo 1 — Composição da remuneração.
- ✅ Submódulo 2.1 — 13º salário e férias.
- ✅ Submódulo 2.2 — Encargos sociais.
- ✅ Submódulo 2.3 — VT, VA e benefícios.
- ✅ Módulo 3 — Provisão para rescisão.
- ✅ Módulo 4 — Reposição do profissional ausente.
- ✅ Módulo 5 — Insumos mensalizados.
- ✅ Alocação de insumos por empregado, por posto ou por rateio global proporcional aos postos elegíveis, com distribuição de centavos.
- ✅ Módulo 6 — Custos indiretos, lucro e tributos.
- ✅ Fator de cobertura por posto.
- ✅ Cálculo DEMO básico.
- ✅ Consolidação por módulo com Decimal.js, quantidade e fator de cobertura de cada posto.
- ✅ Total do Submódulo 2.3 baseado nos benefícios líquidos, sem somar linhas intermediárias de VT.

### Qualidade

- ✅ Teste de teto do Vale-Transporte.
- ✅ Teste de fator de cobertura.
- ✅ Teste de mensalização de insumo.
- ✅ `npm run build` aprovado.
- ✅ `npm run typecheck` aprovado.
- ✅ Testes de rateio global, arredondamento, modalidades, validação e incidência de custos indiretos.
- ✅ Testes de apresentação da auditoria, cálculo inválido e justificativas anteriores.
- ✅ Imagem Docker de produção construída e iniciada localmente; página e `/api/health` responderam.
- ✅ `node_modules/`, `dist/` e arquivos de ambiente excluídos do Git.
- ✅ Dockerfile multi-stage, usuário sem privilégios e healthcheck em `/api/health`.

## Em andamento

Os passos 1 a 3 e verificações iniciais no passo 4 estão disponíveis. O usuário pode salvar explicitamente um snapshot como nova planilha ou nova versão vinculada à própria conta. A edição não é autosalva; justificativas e demais alterações só persistem quando uma versão é salva. Parâmetros não homologados são identificados como demonstrativos.

## Pendências imediatas

### Motor e regras

- ⏳ Completar os fixtures oficiais de limpeza 44h e vigilância 12x36.
- ⏳ Homologar salários, CCTs, ISS, encargos e demais parâmetros.
- ⏳ Adicionar os nove cenários de aceite do PRD.
- ⏳ Implementar regime `SEM_DEMO`.
- ⏳ Formalizar regras tributárias por regime e competência.
- ⏳ Revisar bases individuais dos encargos com especialista.
- ⏳ Adicionar cálculo mensal por competência para transições tributárias.
- ⏳ Testar paridade com os referenciais oficiais.

### Aplicação

- ✅ Criar aplicação Next.js + TypeScript e shell inicial.
- 🔄 Implementar assistente de quatro passos; a auditoria do passo 4 agora confere campos e datas de insumos, benefícios e referências de CCT com avisos não bloqueantes, mas não cobre todas as verificações do PRD.
- ✅ Implementar resumo financeiro em tempo real conectado a `calculate`.
- 🔄 Perfis tributários: Lucro Presumido e Lucro Real apresentam percentuais iniciais editáveis e não homologados; os cálculos específicos de Simples Nacional e CPRB continuam pendentes.
- ✅ Implementar criação, duplicação, edição e remoção de postos.
- ✅ Mostrar profissionais equivalentes por quantidade de postos e oferecer sugestões editáveis de cobertura por escala.
- ✅ Formatar campos monetários dos postos e insumos em reais durante o preenchimento.
- ✅ Implementar acordeão dos módulos retornados pelo motor.
- 🔄 Implementar modelos pré-configurados; existe apenas uma estrutura inicial demonstrativa.
- 🔄 Cadastrar metadados de referências de CCT vinculados ao snapshot da planilha; catálogo compartilhado, conteúdo/cláusulas e homologação continuam pendentes.
- ✅ Implementar cadastro de insumos com fonte, data, fundamento e memória de rateio.
- 🔄 Pesquisa de insumos com IA e ajuda contextual são fluxos distintos. Somente OpenAI e DeepSeek estão habilitados/previstos; Gemini permanece intencionalmente desativado. As três rotas de IA compartilham validação estrita de Origin contra `BETTER_AUTH_URL`. Ajuda contextual autenticada foi exercitada com ambos os provedores; nesta rodada, uma pesquisa real da OpenAI retornou sem citações formais e o fallback DeepSeek expirou após 90 segundos. A pesquisa com citação, aceite e conferência humana continua pendente. Nenhuma cotação ou preço é considerado verificado.
- 🔄 Proteger consultas de IA com login por e-mail e senha, cadastro e redefinição pelo administrador e limite padrão de 30 consultas diárias por usuário, ajustável. Login e limite foram testados em PostgreSQL isolado; implantação pública e proteção de tráfego ainda exigem validação.
- ⏳ Implementar importação de kit padrão de insumos, completar verificações do PRD e visão analítica. O XLSX inclui abas individuais por posto, rubricas, bases, taxas e referências disponíveis, mas continua estático e não atende a todos os requisitos do PRD.

### Persistência e segurança

- 🔄 Backend de autenticação/administração e PostgreSQL local estão implementados. Planilhas são salvas por ação explícita em snapshots versionados por proprietário; implantação com banco de produção ainda pendente.
- ✅ `plan_documents` e `plan_versions` guardam título e snapshot JSON completo; versões não podem ser atualizadas nem apagadas, e planilhas podem ser arquivadas logicamente. O limite do snapshot é 512 KB; testes unitários cobrem limite do corpo, streaming, UTF-8 e JSON malformados, e testes de integração em PostgreSQL descartável cobrem criação, nova versão, leitura, isolamento por proprietário e arquivamento. O escopo ainda é por usuário, sem organização, papéis por organização ou trilha de auditoria de eventos.
- ✅ Autenticação e autorização para consultas de IA e administração, com login, cadastro/redefinição de usuários e limite diário. A proteção não se estende à planilha DEMO.
- ⏳ Implementar isolamento por organização e testar acesso cruzado entre organizações.
- ✅ Implementar versionamento imutável por usuário no MVP; pendem auditoria de eventos, retenção e validação da integridade de referência à versão corrente.
- ⏳ Implementar trilha de auditoria.

### Exportações

- 🔄 Exportação XLSX integrada à rota `POST /api/export/xlsx` e ao botão **Baixar Excel**. Inclui resumo, postos, memória, uma aba por posto e abas auxiliares, com rubricas, subtotais, bases, taxas, referências e fórmulas descritivas; usa as cores institucionais, aviso demonstrativo destacado, cabeçalhos, totais, congelamento da primeira linha e configuração de impressão. É estática, ainda sem fórmulas Excel e parcial frente ao RF09. O XML do pacote foi validado; validar abertura visual em Excel/LibreOffice.
- ✅ Criar abas individuais por posto com dados do motor.
- ✅ Incluir planilhas auxiliares de rubricas, benefícios, insumos, parâmetros e alertas, além de abas individuais por posto.
- ⏳ Implementar memória PDF/A.
- ✅ Abrir e inspecionar no LibreOffice em container; conversão em PDF confirma 8 abas/páginas e conteúdo esperado. ⏳ Validar abertura no Excel. A impressão paisagem da página de rubricas tem fonte pequena e pede ajuste posterior de layout.

### Implantação

- ✅ Preparar imagem Docker standalone para serviço App no EasyPanel.
- ✅ Disponibilizar healthcheck HTTP em `/api/health`.
- ⏳ Implantar no EasyPanel real e validar domínio, HTTPS, logs e operação.

## Riscos e decisões necessárias

1. **Homologação normativa:** os percentuais e bases legais não devem ser considerados definitivos sem validação especializada.
2. **Fixtures oficiais:** sem entradas e resultados esperados, não é possível afirmar reprodução dos Cadernos Técnicos.
3. **Tributação:** IBS/CBS, Simples Nacional, CPRB e ISS exigem parâmetros por vigência e competência.
4. **Arredondamento:** deve ser confirmado se o arredondamento ocorre por rubrica, módulo e total.
5. **Escopo:** o PRD contém cinco grandes produtos; recomenda-se concluir cada fase antes de expandir o escopo.

## Próximos passos para acompanhamento

- [x] **1. Revisar o fluxo e a navegação no navegador:** conferir etapas, formulários de insumos, resumo, auditoria e menu em seus estados aberto/fechado, incluindo contador, chevron e hover.
- [ ] **2. Validar IA somente com OpenAI e DeepSeek:** autenticação, origem, limite e sequência automática/fallback passaram nos testes locais; as rotas autenticadas de ajuda contextual retornaram HTTP 200 com ambos os provedores. A pesquisa real foi chamada, mas os resultados não foram aceitos de modo consistente com citação formal e filtro de categoria. Conferir manualmente fontes/datas antes de usar. Gemini está deliberadamente desabilitado.
- [ ] **3. Completar a auditoria orientativa da Fase 3:** ampliadas conferências não bloqueantes para unidade/fundamento, fontes/datas de insumos e benefícios e metadados/vigência cadastrada de CCTs; seguem pendentes as demais verificações do PRD e a homologação de regras legais.
- [x] **4. Exercitar persistência das planilhas no banco local descartável:** criação, nova versão, leitura, isolamento por proprietário e arquivamento passaram. Isolamento por organização e auditoria de eventos permanecem pendentes.
- [ ] **5. Implementar modelos/kit de insumos e biblioteca de CCTs:** foram localizadas referências oficiais e CCTs candidatas, registradas abaixo; importar dados e cláusulas continua pendente de conferência de escopo, vigência e responsável. Não foram criados registros normativos fictícios; a tela atual mantém apenas metadados de CCT por planilha.
- [ ] **6. Validar Excel/PDF:** estilos e estrutura OOXML foram testados; abrir em Excel/LibreOffice depende de ferramenta disponível. Completar fórmulas/memória do RF09 e implementar PDF/A.
- [ ] **7. Implantar no EasyPanel:** configurar banco de produção, HTTPS, limites de tráfego/custos e validar logs e recuperação.

Os modelos pré-configurados e a biblioteca de CCTs continuam pendentes, conforme a seção de aplicação. Até a homologação, os resultados permanecem demonstrativos.

### Conclusão da pesquisa de insumos com IA

- [x] Preparar PostgreSQL local e tabelas de autenticação/cota; manter a configuração de produção pendente.
- [x] Criar administrador local e testar login, cadastro, redefinição de senha e cota em PostgreSQL isolado.
- [x] Configurar localmente as chaves de OpenAI e DeepSeek em `.env.local`; Gemini ainda não foi configurado. Não registrar chaves no Git nem solicitá-las pelo chat.
- 🔄 Teste real do OpenAI produziu resultados com citações; o DeepSeek retornou conteúdo sem anotações de citação aceitas e precisa ser alinhado. Ainda falta revisar fontes, links, preços, unidades e datas.
- [x] Testar automaticamente o fallback OpenAI → DeepSeek e verificar que Gemini continua desativado mesmo com chave presente; testar a rejeição de resultados sem fonte válida.
- [ ] Configurar limites de gastos nos provedores, HTTPS e proteção de tráfego; revisar a segurança antes de liberar o acesso público.
- [ ] Implantar e validar o fluxo completo no EasyPanel, incluindo banco, administrador, pesquisa e logs.

Login, administração e limite diário foram testados em PostgreSQL isolado. Na execução anterior (12/12), chamadas reais falharam com `fetch failed` por restrição de rede; em 13/12, chamadas controladas de ajuda contextual funcionaram com os dois provedores, enquanto resultados de pesquisa sem citação formal continuaram sendo rejeitados. Gemini está deliberadamente desativado. Os comandos de preparação exigem dependências de desenvolvimento e devem ser executados em ambiente administrativo confiável; a imagem de produção não inclui esses scripts. A pesquisa exige conferência humana e não constitui pesquisa de preços homologada. Salvamentos são explícitos e cada alteração salva cria versão imutável; rascunhos não salvos continuam apenas na sessão.

Correções do fluxo local: parser cobre citações aninhadas e normaliza preços numéricos com precisão de centavos; logs de rejeição mantêm apenas contagens e categorias. Testes cobrem rejeição de resultados sem fonte válida, origem inválida, consulta malformada, fallback OpenAI → DeepSeek e bloqueio explícito de Gemini.

Preparação do ambiente local (12/12/2026): adicionados `.env.example` e `docker-compose.yml`; `.env.local` (ignorado pelo Git) contém segredo e senha de banco gerados localmente, além das chaves OpenAI/DeepSeek configuradas pelo operador. PostgreSQL 17 local foi iniciado e está saudável; testes de autenticação/cota passaram. Em teste anterior, OpenAI retornou seis sugestões com URLs citadas; DeepSeek não retornou anotações formais aceitas e foi rejeitado. Isso é evidência histórica, não validação da rodada atual. Nenhum preço foi homologado/verificado. O parser registra apenas contagens/categorias, sem consulta, URL, preço ou texto bruto. A validação autenticada atual de ambos os provedores permanece pendente.

### Achados da revisão de interface

- ✅ A marca retorna à primeira etapa sem apagar o rascunho.
- ✅ O resumo identifica o valor do Módulo 6 como preço final, incluindo os módulos anteriores, e exibe os percentuais informados pelo motor por item.
- ✅ O nome acessível da marca corresponde ao texto visível; o alvo de toque dos alertas foi ampliado.
- ✅ A navegação de acesso e administração foi separada da etapa de insumos; login e gestão de usuários ficam em painel lateral, enquanto o assistente e o resumo financeiro permanecem no fluxo principal.

### Rodada implementada — navegação e formulários de insumos

Implementação local concluída e revisada no navegador; a validação com provedores reais continua pendente. A navegação usa áreas do produto e estados explícitos para destinos que ainda não existem. O rascunho continua limitado à sessão do navegador.

- ✅ Organizar o menu lateral em **Painel**; **PCFP** (Licitação, Dispensa de licitação e SRP); **Recomposição de Custos** (Repactuação, Reajuste e Reequilíbrio/Revisão); **Configurações**.
- ✅ Situar o fluxo atual em **PCFP → Licitação**; Painel, modalidades e recomposição ainda sem tela aparecem como em desenvolvimento. Administração de usuários e limites fica em Configurações para administradores, e a conta no perfil do cabeçalho.
- ✅ Reorganizar o Passo 3 em abas de **Materiais**, **Uniformes**, **EPIs**, **Vale-transporte** e **Vale-alimentação**, preservando o estado dos formulários, pesquisas e sugestões ao alternar abas.
- ✅ Criar campos específicos demonstrativos para unidade/especificação de material, grade e intervalo de reposição de uniforme, CA/validade informada de EPI, trajeto de vale-transporte e documento coletivo de vale-alimentação. Esses metadados não alteram as fórmulas do motor; a aplicação não valida CA, fonte, vigência ou regra coletiva.
- ✅ Adicionar assistência contextual por item/posto com aceite individual ou em conjunto e geração de nova rodada. O servidor restringe categorias/campos, exige sessão e origem autorizada e usa a cota diária existente. Pesquisa de preços é fluxo separado. Gemini permanece desativado nesta rodada; valores monetários, fontes, datas, CA e referências oficiais recebem orientação para conferência e não são preenchidos pela ajuda contextual.
- ✅ Separar a assistência de preenchimento da pesquisa de preços. Pesquisa com fontes permanece disponível nas abas Materiais, Uniformes e EPIs; categoria, URL citada e data informada pela fonte são mantidas para revisão, em campo separado da data em que a pessoa conferiu a fonte.
- ✅ Preservar os dados de vale-transporte e vale-alimentação por posto ao avançar/voltar no assistente. Alterações permanecem em sessão até o salvamento explícito de uma planilha/versionamento; rascunhos não salvos não persistem após recarregar ou fechar a página.
- ✅ Revisar o menu e os estados aberto/fechado no navegador desktop; typecheck, testes existentes e build passaram.
- ⏳ Revisar a responsividade em celular/tablet e validar sugestões aceitas/recusadas e fluxo autenticado com provedores reais; conferir manualmente fontes e datas. Não homologar valores, CA, fontes ou regras legais nesta rodada.

Referência observada: o dashboard do CoteGov usa menu lateral agrupado e cabeçalho de módulo; formulários usam abas e ajuda contextual. O aceite é explícito no PlanilhaGov; valores monetários e fatos que exigem fonte oficial não são sugeridos como verificados.

### Refinamento visual do menu — 2026-12-13

- ✅ Padronizar cabeçalhos de **Visão geral**, **PCFP**, **Recomposição de custos** e **Configurações** sem ícones, em caixa alta e peso regular; ícones ficam nos itens de navegação.
- ✅ Manter contador de submenus visível somente quando o grupo está fechado; no PCFP, o contador indica 3 opções.
- ✅ Manter o chevron de 13 px alinhado à direita nos estados aberto e fechado e adicionar realce sutil de hover.
- ✅ Verificar os estados no navegador e `git diff --check`; `npm run typecheck`, `npm test` (27 testes) e `npm run build` passaram após a rodada de refinamento.
- ✅ Refinar a barra superior com seletor de módulo, breadcrumb hierárquico, fundo cinza claro e menu compacto da conta com opções de perfil, administração e saída.
- ✅ Retirar o reinício do modelo da navegação global; a ação continua na etapa de escopo. A barra superior permanece presa ao topo durante a rolagem; o menu lateral também permanece fixo no desktop.
- ✅ Em telas estreitas, recolher a navegação lateral atrás do botão sanduíche e abrir como painel sobreposto, fechável pelo botão, toque fora ou tecla Esc.

## Comandos de validação

```bash
npm install
npm run build
npm run typecheck
npm test
docker build -t planilhagov .
```

### Fechamento da rodada — 2026-12-13

- ✅ Testes de persistência executados no container `repactuagov-integration-test`, PostgreSQL separado e descartável, na porta local `54330`; a base de desenvolvimento na porta `54329` não foi usada. Criação, nova versão, isolamento entre proprietários, leitura e arquivamento passaram. O script `npm run test:integration` desativa o rate limit somente em `NODE_ENV=test` para permitir repetição consistente.
- ✅ Testes automatizados passaram: 34 testes (`npm test`), 2 testes de integração PostgreSQL, `npm run typecheck` e `npm run build` com Next.js 16.5.1.
- ✅ O XLSX recebeu cores institucionais (`#2459E8`, `#0D1526`, fundos sutis e aviso em âmbar), cabeçalhos, totais destacados, congelamento da primeira linha e configuração de impressão. O teste novo confere os estilos e a estrutura; todas as partes XML do arquivo gerado foram lidas por parser XML, e oito abas foram produzidas no cenário DEMO. Excel e LibreOffice não estão disponíveis para abertura visual neste ambiente. A exportação permanece estática, sem fórmulas.
- ✅ Chamadas reais autenticadas da rota de ajuda contextual retornaram HTTP 200 e campos utilizáveis na OpenAI e na DeepSeek, usando usuário temporário e PostgreSQL descartável. Chamadas reais de pesquisa foram realizadas, mas não produziram resultado utilizável de forma consistente: o parser rejeitou saídas sem anotação formal de citação e o filtro de categoria removeu itens que não pertenciam à categoria solicitada. Nenhum preço foi copiado ou declarado verificado. Conferir manualmente fontes e datas antes do uso continua pendente.
- ✅ A sequência OpenAI → DeepSeek e o bloqueio do Gemini foram validados em testes automatizados com respostas controladas; o DeepSeek foi tentado após falha/resposta sem citação da OpenAI.
- 🔄 Referências para modelos e CCT: o [Anexo VII-D da IN SEGES nº 5/2017](https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-no-5-de-26-de-maio-de-2017-atualizada) permanece como estrutura oficial de referência, adaptável ao serviço; não se devem reutilizar valores antigos como atuais. Foram localizadas no Mediador as CCTs candidatas **BA000020/2025 (MR001396/2025)**, para a categoria de limpeza em Feira de Santana e região, e **TO000012/2026 (MR002367/2026)**, para asseio/conservação no Tocantins. O extrato da Bahia está [no Mediador](https://mediador.trabalho.gov.br/sistemas/mediador/Resumo/ResumoVisualizar?NrSolicitacao=MR001396%2F2025); o extrato do Tocantins está [no Mediador](https://mediador.trabalho.gov.br/sistemas/mediador/Resumo/ResumoVisualizar?nrSolicitacao=MR002367%2F2026). A pesquisa do portal exibiu resultados, mas a visualização integral em algumas tentativas foi bloqueada pela validação de segurança do próprio site. Estas são candidatas, não referências aplicadas: confirmar sindicatos, abrangência municipal, vigência, cláusulas e eventuais aditivos antes de importar. Nenhuma cláusula ou parâmetro foi incorporado ao cálculo.
- ⏳ A galeria de modelos/kit de insumos e a biblioteca de CCTs ainda não foram implementadas. Implantação EasyPanel pode aguardar, conforme orientação do usuário.
