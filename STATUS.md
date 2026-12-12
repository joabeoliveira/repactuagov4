# PlanilhaGov — Status do Projeto

Última atualização: 2026-12-12
Branch: `main`

## Resumo

O projeto está na **Fase 2 — Interface inicial em andamento**. A aplicação Next.js permite editar parâmetros, postos e insumos DEMO, calcular com o motor e consultar o resumo e a memória por módulo. Uma primeira versão da auditoria orientativa apresenta alertas existentes e justificativas de sessão. Persistência, autenticação, visão analítica e exportação ainda não foram implementados.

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

Os passos 1 a 3 e uma auditoria orientativa inicial no passo 4 estão disponíveis. A interface não salva rascunhos ou justificativas entre sessões e identifica parâmetros não homologados como demonstrativos.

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
- 🔄 Implementar assistente de quatro passos; a auditoria do passo 4 apresenta os alertas existentes, mas não cobre todas as verificações do PRD.
- ✅ Implementar resumo financeiro em tempo real conectado a `calculate`.
- 🔄 Perfis tributários: Lucro Presumido e Lucro Real apresentam percentuais iniciais editáveis e não homologados; os cálculos específicos de Simples Nacional e CPRB continuam pendentes.
- ✅ Implementar criação, duplicação, edição e remoção de postos.
- ✅ Mostrar profissionais equivalentes por quantidade de postos e oferecer sugestões editáveis de cobertura por escala.
- ✅ Formatar campos monetários dos postos e insumos em reais durante o preenchimento.
- ✅ Implementar acordeão dos módulos retornados pelo motor.
- 🔄 Implementar modelos pré-configurados; existe apenas uma estrutura inicial demonstrativa.
- ⏳ Implementar biblioteca de CCTs.
- ✅ Implementar cadastro de insumos com fonte, data, fundamento e memória de rateio.
- 🔄 Sugerir insumos e uniformes com IA, fontes e datas informadas, priorizando compras governamentais; OpenAI, DeepSeek e Gemini são tentados nessa ordem. A integração ainda depende de configuração e validação com chaves e fontes reais; sugestões exigem conferência manual.
- 🔄 Proteger consultas de IA com login por e-mail e senha, cadastro e redefinição pelo administrador e limite padrão de 30 consultas diárias por usuário, ajustável. Login e limite foram testados em PostgreSQL isolado; implantação pública e proteção de tráfego ainda exigem validação.
- ⏳ Implementar importação de kit padrão de insumos, demais verificações orientativas, visão analítica e exportações.

### Persistência e segurança

- ⏳ Criar backend e PostgreSQL.
- ⏳ Implementar entidades descritas em `schema.md`.
- ⏳ Implementar autenticação e autorização.
- ⏳ Implementar isolamento por organização.
- ⏳ Implementar versionamento imutável.
- ⏳ Implementar trilha de auditoria.

### Exportações

- ⏳ Exportar Excel com ExcelJS.
- ⏳ Criar abas individuais por posto.
- ⏳ Criar planilhas auxiliares.
- ⏳ Implementar memória PDF/A.
- ⏳ Validar abertura no Excel e LibreOffice.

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

- [x] **1. Revisar a interface no navegador:** percorrer os passos do assistente, incluindo o cadastro de insumos, o resumo financeiro e a auditoria orientativa.
- [ ] **2. Validar o motor:** comparar os cálculos com referenciais oficiais e homologar com especialistas as regras, os parâmetros, o rateio e o arredondamento dos insumos.
- [ ] **3. Ampliar a auditoria e implementar a visão analítica:** adicionar e homologar verificações orientativas, mantendo claros os limites das análises disponíveis.
- [ ] **4. Adicionar exportação Excel/PDF:** definir os requisitos dos arquivos e da memória de cálculo, implementar as exportações e validar sua abertura.
- [ ] **5. Implementar persistência e validar a implantação no EasyPanel:** desenvolver o armazenamento dos dados e testar a operação real, incluindo domínio, HTTPS e logs.

Os modelos pré-configurados e a biblioteca de CCTs continuam pendentes, conforme a seção de aplicação. Até a homologação, os resultados permanecem demonstrativos.

### Conclusão da pesquisa de insumos com IA

- [ ] Configurar um PostgreSQL dedicado e preparar as tabelas de autenticação e limite de consultas.
- [ ] Criar a primeira conta de administrador em ambiente confiável e testar cadastro de usuários, redefinição de senha e limites.
- [ ] Configurar as chaves dos provedores desejados no servidor: OpenAI como principal, seguida por DeepSeek e Gemini. Não registrar chaves no Git nem solicitá-las pelo chat.
- [ ] Testar pesquisas com chaves reais, confirmar a compatibilidade dos modelos e conferir links, preços, unidades e datas nas fontes.
- [ ] Testar a passagem para o provedor seguinte quando o anterior falhar, inclusive quando não houver fonte válida.
- [ ] Configurar limites de gastos nos provedores, HTTPS e proteção de tráfego; revisar a segurança antes de liberar o acesso público.
- [ ] Implantar e validar o fluxo completo no EasyPanel, incluindo banco, administrador, pesquisa e logs.

Login, administração e limite diário foram testados em PostgreSQL isolado; a integração com provedores e fontes reais ainda não foi validada. As instruções de configuração estão no README. Os comandos de preparação exigem dependências de desenvolvimento e devem ser executados em ambiente administrativo confiável; a imagem de produção não inclui esses scripts. A pesquisa exige conferência humana e não constitui pesquisa de preços homologada. As planilhas continuam sem salvamento permanente.

Correções do fluxo local: modelo padrão Gemini atualizado para `gemini-3.8-flash`; parser cobre citações aninhadas e normaliza preços numéricos com precisão de centavos; logs de rejeição mantêm apenas contagens e categorias. Testes também cobrem sequência de fallback, origem inválida, consulta malformada e bloqueio sem chave sem consumir cota.

Preparação do ambiente local (12/12/2026): adicionados `.env.example` e `docker-compose.yml`; `.env.local` (ignorado pelo Git) contém segredo e senha de banco gerados localmente, além das chaves de OpenAI/DeepSeek configuradas pelo operador. PostgreSQL 17 local foi iniciado e está saudável; tabelas foram preparadas e `tests/auth.integration.test.ts` passou (cadastro administrativo, login, controle de acesso, validação de origem/consulta e cota concorrente). A conta administrativa inicial foi criada com as variáveis locais fornecidas pelo operador; `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` foram removidas do arquivo após o bootstrap. O servidor local ativo usa a porta 3001; `BETTER_AUTH_URL` foi alinhada a essa origem e a rota de pesquisa respondeu 401 sem sessão (a origem foi aceita). Página local e healthcheck responderam com HTTP 200. O prompt exige link Markdown por item, URL idêntico no campo fonte e anotação `url_citation`. Uma consulta real ao OpenAI retornou seis sugestões com URLs citados e datas válidas; os preços ainda exigem conferência humana. Após o prompt corrigido, o DeepSeek retornou itens, mas sem anotações formais de citação; foram rejeitados. Um timeout do DeepSeek levou ao aumento do prazo por provedor para 90s (OpenAI 30s, Gemini 45s), dentro do limite de 180s da rota. O fluxo do DeepSeek segue pendente até alinhar seu formato de citação com o filtro sem afrouxar a validação. Nenhum preço foi homologado/verificado. O parser registra apenas contagens/categorias de rejeição e total de citações, sem consulta, URL, preço ou texto bruto. Falta conferir manualmente os resultados/fontes e a experiência autenticada na interface.

### Achados da revisão de interface

- ✅ A marca retorna à primeira etapa sem apagar o rascunho.
- ✅ O resumo identifica o valor do Módulo 6 como preço final, incluindo os módulos anteriores, e exibe os percentuais informados pelo motor por item.
- ✅ O nome acessível da marca corresponde ao texto visível; o alvo de toque dos alertas foi ampliado.

## Comandos de validação

```bash
npm install
npm run build
npm run typecheck
npm test
docker build -t planilhagov .
```
