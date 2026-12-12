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
- ✅ Implementar criação, duplicação, edição e remoção de postos.
- ✅ Implementar acordeão dos módulos retornados pelo motor.
- 🔄 Implementar modelos pré-configurados; existe apenas uma estrutura inicial demonstrativa.
- ⏳ Implementar biblioteca de CCTs.
- ✅ Implementar cadastro de insumos com fonte, data, fundamento e memória de rateio.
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

## Próximo marco recomendado

Prosseguir com a **Fase 2**, começando por:

1. revisar e homologar as regras/valores demonstrativos com especialistas;
2. homologar as regras de alocação e arredondamento de insumos do Passo 3;
3. ampliar modelos pré-configurados sem embutir parâmetros legais não homologados;
4. ampliar e homologar as verificações da auditoria orientativa do Passo 4;
5. iniciar exportação somente após definir os requisitos de arquivo e memória de cálculo.

## Comandos de validação

```bash
npm install
npm run build
npm run typecheck
npm test
docker build -t planilhagov .
```
