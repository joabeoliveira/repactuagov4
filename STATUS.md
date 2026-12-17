# PlanilhaGov — Status do Projeto

Última atualização: 2026-12-16
Branch: `main`

## Estado atual (17/12/2026)

Todas as frentes funcionais das **Fases 1 a 5 do PRD** estão implementadas e integradas sob o padrão visual unificado da tela **Licitação**, sem nenhum item `"Em breve"` no menu:
- **Planejamento e PCFP (RF01, RF02, RF10):** Painel inicial com 10 modelos pré-construídos calculáveis (9 DEMO + 1 Sem DEMO), assistente de 4 passos, **Modo Planilha (estilo Excel)** com barra de fórmulas (`fx`), **Montar com IA** (`/api/ai/plan-draft`), **Dispensa de licitação**, **SRP**, **Visão analítica** e auditoria orientativa ampliada.
- **Julgamento — Fase 5 (RF04):** **Análise de propostas de licitantes e exequibilidade** (`src/engine/proposal-analysis.ts` + `src/app/proposal-analysis-panel.tsx`), comparando rubrica por rubrica contra a referência, verificando o patamar da IN SEGES/ME nº 73/2022 (75%) e gerando **Minuta de Diligência** fundamentada na Súmula TCU nº 262.
- **Recomposição e Gestão Contratual — Fase 4 (RF03, RF05, RF06, RF08):** Repactuação, Reajuste e Reequilíbrio rápidos (com aplicação à base), Renovação (Ano 2+), Revisão Tributária CBS/IBS, **Alterações contratuais** com monitoramento separado de acréscimo/supressão frente aos limites de 25%/50% (art. 125), **Medição mensal, IMR e glosas**, e **Conta-Depósito Vinculada × Pagamento pelo Fato Gerador** (art. 121, § 3º) com simulador de movimentações.
- **CCT, Configurações e Exportação (RF07, RF09):** triagem orientativa de cláusulas de CCT (art. 135, § 1º) com aplicação de piso/VA, tela **Configurações gerais** (órgão/UASG/padrões), script de inicialização de produção `scripts/init-production.mjs`, guia `docs/deploy-easypanel.md`, e exportação XLSX/PDF completa no DEMO com abas de Reajuste, Reequilíbrio e cabeçalho do órgão/UASG.
- Permanecem fora de escopo (evolução futura / externos): homologação normativa oficial, certificação externa veraPDF, fixtures oficiais dos Cadernos Técnicos por UF e isolamento multi-organização.

As seções históricas abaixo registram o estado das respectivas rodadas; algumas pendências iniciais foram concluídas nas seções posteriores.

## Validação desta rodada (13/12/2026)

- ✅ `npm.cmd run typecheck`, `npm.cmd test` (38 testes) e `npm.cmd run build` concluíram com sucesso em Node 26.13.1/npm 11.4.1. A falta de memória descrita anteriormente não se reproduziu; os comandos foram executados separadamente, sem encerrar processos Node alheios.
- ✅ Para limpeza e conservação em Feira de Santana, BA000020/2025 coincide inicialmente em território/categoria, mas só até 31/12/2026; o extrato não lista aditivo. Não foi localizado sucessor registrado em 13/12/2026, e o SEAC-BA anunciou AGE para discutir a CCT 2027. No Tocantins, TO000012/2026 cobre limpeza ambiental; TO000036/2026 foi adicionada separadamente para limpeza pública/urbana, parques e áreas verdes. O nome patronal foi completado com base no CNPJ 08.573.975/0001-10. Todas permanecem pendentes; nenhuma cláusula ou valor alimenta cálculos.
- ⚠️ A pesquisa real foi tentada sem exibir credenciais. No sandbox, as conexões falharam com `EACCES`. Em uma chamada controlada com acesso ampliado, OpenAI respondeu sem sugestões/citações formais (zero citações) e o fallback DeepSeek expirou em 90 segundos. Nenhum preço foi apresentado; verificar com o provedor/configuração em ambiente de execução autorizado. A documentação atual confirma que o formato da API usado é suportado.
- ✅ LibreOffice abriu o XLSX em container Docker local (sem pull, rede desativada e arquivo montado como somente leitura) e converteu as 8 abas em PDF. As abas de posto agora imprimem em duas páginas de largura, com linha de título e colunas A:E repetidas; a página de rubricas ficou legível a 100%, embora a impressão detalhada gere mais páginas. Azul institucional, aviso demonstrativo, zeros e conteúdo foram conferidos. Excel não foi validado.
- ✅ PostgreSQL local acessível. Foi criado o banco isolado `planilhagov_codex_test_20261213`, sem tocar em `planilhagov`; preparação de autenticação e os 2 testes de integração passaram.

## Resumo

O projeto mantém a **Fase 2 em andamento**, com entregas parciais das Fases 3 e 4. A aplicação Next.js inclui os fluxos DEMO e Sem DEMO, resumo financeiro, memória por módulo, auditoria orientativa e visão analítica por posto/rubrica. O PostgreSQL guarda contas, cotas, versões explícitas por usuário e o catálogo compartilhado de CCTs. XLSX possui abas por posto e fórmulas dinâmicas com valores em cache; PDF A4 é gerado com recursos de PDF/A-2b, ainda sem certificação externa. Permanecem pendentes a validação do arquivo no Excel, catálogo de cláusulas homologadas, isolamento por organização, trilha de auditoria de eventos, implantação de produção e Fase 5.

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
| Fase 4 | Repactuação, reajuste, medições, IMR, conta vinculada e aditivos | 🔄 Parcial |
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

- ✅ Regime `SEM_DEMO`, reajuste/reequilíbrio dos itens e projeção de renovação implementados.
- ✅ Cálculo por competência e projeção CBS/IBS com anos pendentes explicitados; usar os valores apenas como simulação orientativa.
- 🔄 Fixtures demonstrativos de limpeza 44h e vigilância 12x36 disponíveis; faltam resultados esperados oficiais por UF para declarar paridade com Cadernos Técnicos.
- 🔄 Cenários de aceite 2, 3, 4, 8 e 9 verificados; cenários 1, 5 e 6 ainda dependem de validação oficial, referência de alíquotas e recálculo em Excel/LibreOffice.
- ⏳ Homologar salários, CCTs, ISS, encargos, bases e demais parâmetros com fontes vigentes e especialistas.

### Aplicação

- ✅ Criar aplicação Next.js + TypeScript e shell inicial.
- 🔄 Implementar assistente de quatro passos; a auditoria do passo 4 agora confere campos e datas de insumos, benefícios e referências de CCT com avisos não bloqueantes, mas não cobre todas as verificações do PRD.
- ✅ Implementar resumo financeiro em tempo real conectado a `calculate`.
- ✅ Perfis tributários: Lucro Presumido, Lucro Real, Simples Nacional (Anexo IV) e Desonerado · CPRB selecionáveis, com percentuais iniciais editáveis e não homologados (simulação do DAS e reoneração da folha; ver 15/12/2026).
- ✅ Implementar criação, duplicação, edição e remoção de postos.
- ✅ Mostrar profissionais equivalentes por quantidade de postos e oferecer sugestões editáveis de cobertura por escala.
- ✅ Formatar campos monetários dos postos e insumos em reais durante o preenchimento.
- ✅ Implementar acordeão dos módulos retornados pelo motor.
- ✅ Catálogo de modelos DEMO e Sem DEMO com kits demonstrativos; campos de salário e preço não são inventados.
- ✅ Referências CCT podem ser cadastradas no rascunho, copiadas para o snapshot e compartilhadas no catálogo PostgreSQL; busca remota e paginação estão disponíveis. Conteúdo/cláusulas e homologação continuam pendentes.
- ✅ Implementar cadastro de insumos com fonte, data, fundamento e memória de rateio.
- 🔄 Pesquisa de insumos com IA e ajuda contextual são fluxos distintos. Somente OpenAI e DeepSeek estão habilitados/previstos; Gemini permanece intencionalmente desativado. As três rotas de IA compartilham validação estrita de Origin contra `BETTER_AUTH_URL`. Ajuda contextual autenticada foi exercitada com ambos os provedores; nesta rodada, uma pesquisa real da OpenAI retornou sem citações formais e o fallback DeepSeek expirou após 90 segundos. A pesquisa com citação, aceite e conferência humana continua pendente. Nenhuma cotação ou preço é considerado verificado.
- 🔄 Proteger consultas de IA com login por e-mail e senha, cadastro e redefinição pelo administrador e limite padrão de 30 consultas diárias por usuário, ajustável. Login e limite foram testados em PostgreSQL isolado; implantação pública e proteção de tráfego ainda exigem validação.
- ✅ Visão analítica por posto, módulos e memória de rubrica disponível no Passo 4.
- ⏳ Completar verificações orientativas do PRD e validar textos com revisão de domínio; os alertas não bloqueiam o fluxo.
- ⏳ Pesquisa de preços real ainda precisa de conferência humana das fontes, datas, unidades e valores; nenhuma cotação foi homologada.

### Persistência e segurança

- 🔄 Backend de autenticação/administração e PostgreSQL local estão implementados. Planilhas são salvas por ação explícita em snapshots versionados por proprietário; implantação com banco de produção ainda pendente.
- ✅ `plan_documents` e `plan_versions` guardam título e snapshot JSON completo; versões não podem ser atualizadas nem apagadas, e planilhas podem ser arquivadas logicamente. O limite do snapshot é 512 KB; testes unitários cobrem limite do corpo, streaming, UTF-8 e JSON malformados, e testes de integração em PostgreSQL descartável cobrem criação, nova versão, leitura, isolamento por proprietário e arquivamento. O escopo ainda é por usuário, sem organização, papéis por organização ou trilha de auditoria de eventos.
- ✅ Autenticação e autorização para consultas de IA e administração, com login, cadastro/redefinição de usuários e limite diário. A proteção não se estende à planilha DEMO.
- ⏳ Implementar isolamento por organização e testar acesso cruzado entre organizações.
- ✅ Implementar versionamento imutável por usuário no MVP; pendem auditoria de eventos, retenção e validação da integridade de referência à versão corrente.
- ⏳ Implementar trilha de auditoria.

### Exportações

- ✅ Exportação XLSX integrada à rota `POST /api/export/xlsx` e ao botão **Baixar Excel**. Inclui resumo, postos, memória, abas auxiliares e fórmulas dinâmicas com valores em cache. LibreOffice foi usado para inspeção visual anterior; abrir e recalcular em Excel permanecem pendentes.
- ✅ Criar abas individuais por posto com dados do motor.
- ✅ Incluir planilhas auxiliares de rubricas, benefícios, insumos, parâmetros e alertas, além de abas individuais por posto.
- ✅ Relatório PDF A4 com fontes incorporadas e metadados de perfil PDF/A-2b; ⏳ validar com veraPDF ou certificador equivalente antes de afirmar conformidade PDF/A.
- ✅ Abrir e inspecionar no LibreOffice em container; abas de posto em duas páginas de largura e cabeçalhos/identificadores repetidos. ⏳ Validar abertura no Excel. A impressão detalhada ocupa mais páginas, com rubricas legíveis.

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
- [ ] **2. Validar IA somente com OpenAI e DeepSeek:** autenticação, origem, limite e fallback passaram nos testes locais; ajuda contextual autenticada retornou HTTP 200 com ambos. Na pesquisa real desta rodada, OpenAI não retornou citações formais e DeepSeek expirou em 90 s. Gemini permanece desabilitado; nenhum preço foi aceito.
- [x] **3. Completar a auditoria orientativa da Fase 3:** conferências não bloqueantes ampliadas em `auditInput` (`AUDIT_*`: parâmetros sem unidade/fundamento/fonte/vigência, vigência invertida, insumos sem fonte/valor zerado/datas, benefícios de VT e adicionais, CCT não vinculada, dias úteis do contrato) com `tests/auditoria-ampliada.test.ts`; seguem pendentes a homologação de regras legais e ajustes finos de texto.
- [x] **4. Exercitar persistência das planilhas no banco local descartável:** criação, nova versão, leitura, isolamento por proprietário e arquivamento passaram. Isolamento por organização e auditoria de eventos permanecem pendentes.
- [x] **5. Implementar modelos/kit demonstrativo e biblioteca de CCTs:** catálogo compartilhado no PostgreSQL, GET público com busca por texto/UF e paginação, POST autenticado com Origin confiável, deduplicação por registro/UF/vigência e estado sempre pendente. Criar cópia no snapshot não aplica cláusulas nem parâmetros ao motor. Falta exercitar leitura/publicação HTTP com sessão autenticada; conteúdo homologado e importação de cláusulas permanecem fora do escopo atual.
- [ ] **6. Validar exportações:** fórmulas do XLSX estão implementadas; conferir abertura e recálculo no Excel. O PDF inclui recursos de PDF/A-2b; executar validação em certificador externo.
- [ ] **7. Implantar no EasyPanel:** configurar banco de produção, HTTPS, limites de tráfego/custos e validar logs e recuperação.

Os modelos pré-configurados e a biblioteca de referências CCT estão implementados. O conteúdo das convenções não é interpretado nem homologado; salários e benefícios não são importados automaticamente. Os resultados do motor permanecem demonstrativos até validação de parâmetros e regras.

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
# Implementação da busca de preços estruturada (13/12/2026)

- ✅ A rota de pesquisa consulta registros públicos do Compras.gov.br/PNCP e exibe preço homologado ou estimado, unidade, quantidade, data, município e link derivado do identificador oficial da contratação.
- 🕘 Implementação inicial (substituída pelo ajuste descrito ao final deste arquivo): o fallback tentava localizar preços literais em páginas; os testes reais mostraram baixa adequação para o uso pretendido.
- 🕘 Histórico da abordagem inicial, já substituída: valores de páginas eram tratados como referências e dependiam de unidade explícita.
- 🔎 Teste real controlado da DeepSeek: a busca retornou páginas públicas; no relatório da ANAC foram encontrados valores monetários literais, mas sem unidade explícita e sem contexto suficiente para vincular os valores ao termo pesquisado. Nenhum candidato foi habilitado para adição. Páginas com HTTP 404 ou timeout são descartadas e as demais continuam sendo processadas.
- ⚠️ A busca PNCP consulta até cinco páginas de 100 itens distribuídas pela janela de 365 dias e filtra termos localmente, pois o endpoint não oferece filtro textual livre. Assim, pode não encontrar todo registro compatível. O endpoint nem sempre fornece o município do órgão.
- 🔄 Validar manualmente a qualidade das correspondências e a disponibilidade do endpoint externo em ambiente de execução. Testes automatizados usam mocks; nenhum preço foi homologado.

# AI price estimate fallback update (2026-12-13)

- [x] Per user direction, when PNCP returns no records, the fallback asks the model for an approximate price based on general knowledge. A URL, citation, or verifiable price is not required to show a suggestion.
- [x] The interface labels the suggested value and range as potentially outdated or incorrect. Adding it to the draft leaves source and date blank to signal the required follow-up research; it is not shown as a quote or verified current price.
- [x] The server validates structured JSON, category, unit, amounts, and range. The provider key remains server-side, with response-size and timeout limits.
- [ ] A live generation request has not been exercised in this round. Automated tests use mocked provider responses; a live call may incur provider charges.
# AI access without sign-in (2026-12-13)

- [x] AI price search/estimates and contextual field assistance can be used without an account. Sign-in remains for saving and opening plan versions.
- [x] Anonymous use has a lightweight 30-request daily cap per network address; authenticated users keep their configurable account quota.
- [x] The AI screens no longer show login buttons or hide their forms behind an access check.
- [ ] The anonymous limiter is in-process and resets on server restart; move it to shared storage if deployment needs a persistent cross-instance cap.

# Simplificação do cadastro de insumos (2026-12-13)

- [x] Materiais de consumo calculam quantidade mensal × preço; equipamentos usam vida útil; uniformes e EPIs usam intervalo de reposição.
- [x] Valor residual removido do formulário e da assistência de IA. Snapshots antigos continuam aceitos; o valor antigo só afeta equipamentos e categorias legadas que não identificam o tipo.
- [x] Quantidade e campos de mensalização variam por categoria; README e PRD atualizados.
- [x] `npm run typecheck` e `npm test` passaram (13 testes do motor e 46 testes da suíte complementar).
- [ ] Build de produção pendente nesta rodada.


## Integração das ferramentas contratuais (14/12/2026)

- A área Apoio contratual concentra Revisão Tributária CBS/IBS, Renovação (Ano 2+) e Conta-Depósito Vinculada; a planilha mantém seus quatro passos e os ajustes não são gravados no PlanSnapshot.
- Repactuação tem formulário de sessão, projeção por posto/global, alertas na Auditoria e aba condicional XLSX.
- Renovação e Conta Vinculada têm resumos orientativos na tela e na Auditoria e continuam nas abas XLSX.
- Reajuste em sentido estrito e Reequilíbrio/Revisão estavam indisponíveis nesta data; foram implementados em 15/12/2026 (ver seção seguinte).
- Foram executadas as verificações desta rodada: testes, typecheck, build e diff check.

## Reajuste, reequilíbrio e perfis tributários (15/12/2026)

- ✅ Motor: `calculateReadjustment` (reajuste em sentido estrito, art. 25, § 7º, da Lei nº 14.133/2021). Aplica o índice aos insumos do Módulo 5 com repercussão em custos indiretos, lucro e tributos; exige interregno de 12 meses contados da data-base; extensão à mão de obra é manual e gera alerta de bis in idem; apura retroativo e anual.
- ✅ Motor: `calculateReequilibrium` (reequilíbrio/revisão, art. 25, § 5º). Quantifica variações documentadas de mão de obra, benefícios e insumos, com retroativo e alertas de comprovação e de justificativa ausente; não reconhece o direito.
- ✅ Menu e telas ativos: Reajuste e Reequilíbrio/Revisão com painel de sessão, grade por posto e alertas. A pendência de 14/12/2026 fica superada.
- ✅ Perfis tributários Simples Nacional (Anexo IV) e Desonerado · CPRB passam a ser selecionáveis: DAS informado (Anexo IV zera terceiros e mantém INSS/RAT; Módulo 6 restrito a ISS e DAS) e CPRB com campo de reoneração da folha refletido no Módulo 2.2.
- ✅ Critérios de aceite do PRD (Seção 6) mapeados em `tests/acceptance.test.ts`: cenários 2, 3, 4, 8 e 9 verificados; 1, 5 e 6 registrados como `todo` até a fonte oficial/tabela por competência/fórmulas no XLSX.
- ✅ Verificações desta rodada em Node 26.13.1: `npm run typecheck`, `npm test` (27 testes do motor + 63 da suíte, sendo 60 aprovados e 3 todos de aceite) e `npm run build`.
- ⏳ Permanecem pendentes: regime Sem DEMO, tributação por vigência/competência, fixtures oficiais dos Cadernos Técnicos, fórmulas dinâmicas no XLSX e exportação dos novos simuladores.

## Sem DEMO (motor) e preço por competência (15/12/2026)

- ✅ Motor: `calculateServicePlan` — regime Sem DEMO (PRD, Passo 2, modo enxuto): planilha por itens de serviço (descrição, unidade de medida, quantidade mensal, custo direto unitário), sem os módulos 1 a 4 da dedicação exclusiva. O BDI (custos indiretos, lucro e tributos por dentro/fora) é aplicado pelo mesmo Módulo 6, respeitando o perfil tributário. Validação própria: `SERVICE_ITEMS_REQUIRED`, `SERVICE_ITEM_VALUE_INVALID`, `SERVICE_ITEM_DESCRIPTION_REQUIRED`.
- ✅ Motor: `calculateByCompetence` (RF02 — cálculo mensal por competência). Resolve os parâmetros pela vigência de cada mês (`effectiveFrom`/`effectiveTo`), devolve o valor mensal por competência (AAAA-MM), o total do período e o sinal `variesByCompetence`. É o mecanismo para a transição CBS/IBS plurianual; falta apenas a tabela oficial de alíquotas por ano-calendário.
- ✅ Tela: a área Revisão Tributária · Transição CBS/IBS exibe "Preço mensal por competência" com a tabela mês a mês e o total do período.
- ✅ Cenário 5 do aceite atualizado: mecanismo implementado; permanece `todo` só pela tabela oficial de alíquotas.
- ✅ Verificações desta rodada em Node 26.13.1: `npm run typecheck`, `npm test` (29 testes do motor + 63 da suíte, 60 aprovados e 3 todos de aceite) e `npm run build`.
- ✅ Tela do regime Sem DEMO no ar: item próprio no menu (PCFP › Sem DEMO · itens de serviço) com perfil tributário, vigência, tabela de itens de serviço (código, descrição, unidade, quantidade mensal, custo direto unitário), custo mensal por item e resultado com o BDI detalhado do Módulo 6. O rádio "Sem DEMO" do Passo 1 deixou de ficar desabilitado e leva para essa planilha. O rótulo do subtotal no Módulo 6 passa a ser "Subtotal dos custos diretos" quando a composição é Sem DEMO.
- ✅ Verificações desta rodada (2) em Node 26.13.1: `npm run typecheck`, `npm test` (geral: 64 testes — 61 aprovados, 3 todos de aceite, 0 falhas), `npm run build` e conferência visual no navegador (valor mensal R$ 5.736,88 para 1 item de 40 h × R$ 120,00 com CI 3%, lucro 6%, ISS 5%, PIS 0,65% e COFINS 3%).
- ✅ Modelo "Manutenção Predial sob Demanda" liberado: fica disponível no catálogo como **Sem DEMO**, com hora técnica de eletricista, encanador e pedreiro (quantidade 1, custo direto zerado). O card na tela de PCFP abre a planilha Sem DEMO já carregada; dentro dela há seletor de modelo + botão "Carregar modelo". `buildServiceTemplate` monta os itens e `buildTemplateInput` continua recusando modelos Sem DEMO no fluxo DEMO.
- ✅ Exportação XLSX do Sem DEMO: novo `src/server/service-export-model.ts` (abas Resumo Geral, Itens de Serviço com TOTAL, Memória BDI (M6), Parâmetros e Alertas) e a rota `/api/export/xlsx` passou a aceitar `servicePlan`, com validação de itens (1 a 1.000), perfil tributário, contrato e parâmetros — 400 para payload inválido e 422 para cálculo inválido. Botão "Baixar Excel" na planilha Sem DEMO.
- ✅ Verificações da rodada: `npm run typecheck`, `npm test` (67 testes — 64 aprovados, 3 todos de aceite, 0 falhas) e `npm run build`.
- ✅ Reajuste e reequilíbrio no regime Sem DEMO: `src/engine/service-adjustments.ts` com `calculateServiceReadjustment` (índice sobre o custo direto unitário dos itens, com repercussão no BDI, interregno mínimo de 12 meses contado da data-base e retroativos) e `calculateServiceReequilibrium` (variação documentada do custo direto, com alertas de comprovação e de memória ausente). A planilha Sem DEMO ganhou a área "Reajuste e reequilíbrio dos itens" com os dois simuladores, grade de resultados, itens reajustados/revisados e mensagens de erro amigáveis.
- ✅ Verificações desta rodada: `npm run typecheck`, `npm test` (68 testes — 65 aprovados, 3 todos de aceite, 0 falhas) e `npm run build`.
- ✅ XLSX do Sem DEMO com reajuste e reequilíbrio: a rota `/api/export/xlsx` aceita `serviceAdjustments` (`readjustment` e `reequilibrium`, validados) e gera as abas **Reajuste** e **Reequilíbrio** com premissas, totais, retroativo e itens ajustados. Erros amigáveis na rota: reajuste antes de 12 meses e variação ≤ −100% retornam 400. O botão "Baixar Excel" da planilha Sem DEMO envia os simuladores ativos.
- ✅ Verificações desta rodada: `npm run typecheck`, `npm test` (70 testes — 67 aprovados, 3 todos de aceite, 0 falhas) e `npm run build`.
- ✅ Renovação (prorrogação) no Sem DEMO: `projectServiceRenewal` (motor) projeta os anos da prorrogação (1 a 120 meses) repetindo custo direto e BDI e aplicando o índice anual a cada aniversário; sem provisões de rescisão a expurgar (alerta `RENEWAL_SERVICE_NO_PROVISIONS`); a planilha ganha o bloco "Simular renovação / prorrogação" com tabela por ano e o XLSX ganha a aba **Renovação** (rota valida `serviceAdjustments.renewal`).
- ✅ Verificações desta rodada: `npm run typecheck`, `npm test` (71 testes — 68 aprovados, 3 todos de aceite, 0 falhas) e `npm run build`.
- ✅ Ataque coordenado (4 subagentes em worktrees): (1) **fórmulas dinâmicas no XLSX** (`ooxml-xlsx.ts` grava `<f>` com valor em cache e `<calcPr fullCalcOnLoad="1"/>`; totais/derivados do DEMO, Sem DEMO, Reajuste e Renovação passaram a usar `SUM`/`ROUND`/cálculos A1; verificado com openpyxl — o LibreOffice 6.4 headless deste host não carrega nem CSV trivial, então o recálculo em Excel/LibreOffice não foi comprovado); (2) **relatório PDF A4** (`src/server/pdf-report.ts`, `buildReportPdf` — sem dependências, Helvetica WinAnsi, quebra de linha/página, rodapé "Página X de Y", pt-BR; 6 páginas no cenário DEMO real, conferido com `pdftotext`; NÃO é PDF/A certificado); (3) rota **`/api/export/pdf`** reaproveita a rota XLSX (formato pelo caminho) e as telas (DEMO e Sem DEMO) ganharam o botão "Baixar PDF"; (4) pesquisas com fonte oficial anexadas em `docs/pesquisa-cbs-ibs-lc214.md` (tabela CBS/IBS 2026–2033; achados: 8,7%/17,7% não constam da LC 214; CBS 2027 = 10,5% de referência, 10,4% cobrada; redutor de compras governamentais 39,7% em 2027) e `docs/pesquisa-cadernos-tecnicos-seges.md` (Cadernos Técnicos são por UF, série 2019; portal atrás de login).
- ✅ Verificações desta rodada: `npm run typecheck`, `npm test` (82 testes — 79 aprovados, 3 todos de aceite, 0 falhas) e `npm run build`.
- ✅ Segundo ataque coordenado (3 subagentes em worktrees): (1) **cronograma oficial CBS/IBS 2026–2033** no motor — `src/engine/tax-calendar.ts` (`TAX_TRANSITION_SCHEDULE`, `getTaxTransitionYearRule(year, { cbsReferenceRate?, ibsReferenceRate? })`, `listTaxTransitionSchedule`, `TAX_TRANSITION_CALENDAR_DISCLAIMER`): 2026 (CBS 0,9% / IBS 0,1%) e 2027 (CBS 10,4% = referência 10,5% − 0,1 p.p.; IBS 0,1%) fixos, 2028+ parametrizados pela referência do Senado (IBS = referência × 10/20/30/40/100%; ISS remanescente 90/80/70/60/0%), alertas de pendência e ano fora de 2026–2033 lança erro; tabela `TaxTransitionScheduleTable` na Revisão Tributária; `simulateTaxTransition`/`calculateByCompetence` seguem intactos (aditivo); (2) **fixtures demonstrativos do Cenário 1** — `fixtures/06-limpeza-44h-demonstrativo.json` (cobertura 1, 22 dias, Lucro Real) e `fixtures/07-vigilancia-12x36-demonstrativo.json` (cobertura 2, 15 dias, periculosidade 30%), rotulados como demonstrativos/não homologados, com `tests/cenario1-fixtures.test.ts`; (3) **PDF/A-2b (não certificado)** — `pdf-report.ts` passa a embutir DejaVu Sans/Bold (`FontFile2`, CIDFontType2 Identity-H, ToUnicode, CIDSet), grava XMP + Info, `/Lang` pt-BR, `/ID` e `OutputIntent` sRGB (`assets/icc/sRGB-IEC61966-2.1-lcms.icc`, gerado com LittleCMS); `next.config.ts` ganhou `outputFileTracingIncludes` para `/api/export/**`; conferido com `pdffonts` (emb=yes, uni=yes nas duas fontes), `pdfinfo` (7 páginas A4, sem criptografia) e `pdftotext`; **não há validador veraPDF neste host** e `next build` no worktree com `node_modules` symlink precisa rodar no repo principal.
- ✅ Verificações desta rodada: `npm run typecheck`, `npm test` (37 testes de motor + 86 da suíte: 83 aprovados, 3 todos de aceite, 0 falhas) e `npm run build` (com `assets/` copiado para `.next/standalone`).
- ✅ Terceiro ataque coordenado (3 subagentes em worktrees; dois deles interrompidos pelo encerramento do orquestrador e concluídos por mim): (1) **Cenário 5 — preço plurianual** — novo `src/engine/tax-projection.ts` (`projectTaxScheduleByCompetence(input, { months?, cbsReferenceRate?, ibsReferenceRate?, taxTransition? })`): para cada competência mês a mês resolve a regra do ano no cronograma oficial, injeta a taxa combinada (CBS + IBS) como `targetRate` de `simulateTaxTransition` (memoizada por ano), devolve `months[]`, `years[]` com totais anuais, `pendingMonths`/`pendingYears` quando o ano não tem alíquota fixada (`null`, sem inventar taxa), `variesByCompetence` e `warnings`; erros `TAX_PROJECTION_*`; bloco "Preço mensal plurianual pelo cronograma oficial" na tela de Transição CBS/IBS; 5 testes de motor; (2) **auditoria orientativa ampliada** — `auditInput` em `src/engine/validation.ts` ganhou conferências não bloqueantes `AUDIT_*` (parâmetro sem unidade — agrupada em um único alerta —, sem fundamento/fonte/vigência, vigência invertida, insumo sem fonte/valor zerado/quantidade zero/datas inválidas ou posteriores à referência, benefício VT sem trajeto, viagens/dia > 31, benefício sem referência coletiva, adicional sem valor, CCT não vinculada, dias úteis do contrato fora de 1–31) com `tests/auditoria-ampliada.test.ts` (5 testes); (3) **visão analítica (Passo 4)** — nova área `analytics` no menu (`src/app/analytics-panel.tsx`): resumo por posto, grade dos Módulos 1 a 6 com filtro por posto, memória de cálculo por rubrica em `<details>` acessível, total geral; 3 testes de render em `tests/audit.test.tsx`; `ContractTools` passou a excluir `analytics` do seu tipo de área.
- ✅ Verificações desta rodada: `npm run typecheck`, `npm test` (42 testes de motor + 94 da suíte: 91 aprovados, 3 todos de aceite, 0 falhas) e `npm run build`.
- ⏳ Pendente: validação do Cenário 5 com casos oficiais homologados; validação veraPDF / declaração `pdfaid` no XMP; fixtures oficiais do Cenário 1 (por UF); ajustes de UI/português nos textos de auditoria; demais frentes do PRD (isolamento por organização, trilha de auditoria, CCT compartilhada, kits, EasyPanel, Fase 5).
