# PlanilhaGov — Status do Projeto

Última atualização: 2026-12-11  
Branch: `main`

## Resumo

O projeto está na **Fase 1 — Motor de Cálculo e Suíte de Testes**. A base TypeScript do motor foi criada, compilada e validada com testes automatizados. A interface web e os módulos de gestão contratual ainda não foram implementados.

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
| Fase 2 | Interface React, assistente, modelos e PCFP em acordeão | ⏳ Pendente |
| Fase 3 | Auditoria orientativa, Excel e PDF/A | ⏳ Pendente |
| Fase 4 | Repactuação, reajuste, medições, IMR, conta vinculada e aditivos | ⏳ Pendente |
| Fase 5 | Análise de propostas e exequibilidade | ⏳ Pendente |

## Concluído

### Documentação

- ✅ PRD original versionado em `prd.md`.
- ✅ Especificação do motor em `spec-engine.md`.
- ✅ Modelo de dados e governança em `schema.md`.
- ✅ Fixtures iniciais em `fixtures/`.
- ✅ Este documento de status.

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
- ✅ Módulo 6 — Custos indiretos, lucro e tributos.
- ✅ Fator de cobertura por posto.
- ✅ Cálculo DEMO básico.

### Qualidade

- ✅ Teste de teto do Vale-Transporte.
- ✅ Teste de fator de cobertura.
- ✅ Teste de mensalização de insumo.
- ✅ `npm run build` aprovado.
- ✅ `npm run typecheck` aprovado.
- ✅ `npm test` aprovado: 3 testes.
- ✅ `node_modules/`, `dist/` e arquivos de ambiente excluídos do Git.

## Em andamento

No momento, não há tarefa de implementação em execução. O próximo ciclo deve iniciar a Fase 2.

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

- ⏳ Criar aplicação React + TypeScript.
- ⏳ Implementar assistente de quatro passos.
- ⏳ Implementar resumo financeiro em tempo real.
- ⏳ Implementar cadastro e edição de postos.
- ⏳ Implementar acordeão dos Módulos 1 a 6.
- ⏳ Implementar catálogo de modelos pré-configurados.
- ⏳ Implementar biblioteca de CCTs.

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

## Riscos e decisões necessárias

1. **Homologação normativa:** os percentuais e bases legais não devem ser considerados definitivos sem validação especializada.
2. **Fixtures oficiais:** sem entradas e resultados esperados, não é possível afirmar reprodução dos Cadernos Técnicos.
3. **Tributação:** IBS/CBS, Simples Nacional, CPRB e ISS exigem parâmetros por vigência e competência.
4. **Arredondamento:** deve ser confirmado se o arredondamento ocorre por rubrica, módulo e total.
5. **Escopo:** o PRD contém cinco grandes produtos; recomenda-se concluir cada fase antes de expandir o escopo.

## Próximo marco recomendado

Implementar a **Fase 2 — Interface inicial**, começando por:

1. shell React;
2. formulário do Passo 1;
3. cadastro de postos do Passo 2;
4. integração com `calculate`;
5. resumo financeiro em tempo real;
6. acordeão dos módulos;
7. primeiro modelo pré-configurado.

## Comandos de validação

```bash
npm install
npm run build
npm run typecheck
npm test
```
