# Plano de evolução do RepactuaGov com stack independente

## Objetivo

Evoluir este repositório para um sistema de repactuação de preços independente, que possa ser contratado e habilitado por órgãos interessados sem exigir alterações no CoteGov.

O RepactuaGov terá deploy, banco de dados, autenticação e ciclo de versões próprios. Reaproveitar a stack do CoteGov significa adotar padrões técnicos compatíveis, não importar código interno nem acoplar os sistemas.

## Ponto de partida: status do projeto

Este plano foi ajustado com base no `STATUS.md` atualizado em **2026-12-11**. O status declara:

- Fase 0 (especificação, modelo de dados e fixtures): concluída.
- Fase 1 (motor TypeScript, Decimal.js, validações e testes): base concluída, com pendências de cenários, fixtures e homologação.
- Fase 2 (interface React, assistente, modelos e PCFP em acordeão): pendente e indicada como próximo marco.
- Backend, PostgreSQL, autenticação, isolamento por organização, versionamento e auditoria: ainda pendentes.
- Exportações e módulos de gestão contratual: ainda pendentes.

Portanto, não se deve reiniciar a Fase 0 nem tratar o motor como inexistente. Antes de cada tarefa, confira o `STATUS.md` atual e reconcilie qualquer divergência com o código e os testes. O status é uma fotografia do projeto, não prova automática de que cada item continua igual.

## Decisões arquiteturais

- Manter repositório, implantação, domínio, autenticação e PostgreSQL próprios.
- Não compartilhar banco, tabelas, migrations, credenciais, sessão nem dependências privadas com o CoteGov.
- Começar com habilitação de organizações administrada pelo próprio RepactuaGov. Integração de SSO/OIDC ou sincronização com o CoteGov pode ser adicionada depois, por contrato explícito.
- Se houver associação com o CoteGov, tratar o identificador externo como referência de integração, nunca como prova de autorização.
- Resolver organização e permissões no servidor a partir da sessão. Nunca confiar em identificador de órgão enviado pelo navegador.
- Preservar o motor como domínio puro, determinístico e sem I/O. Parâmetros legais e percentuais devem ter fonte, vigência e versão; não inventar regras nem apresentá-las como homologadas.
- Usar Decimal.js em todo cálculo monetário, incluindo consolidações, e manter dados suficientes para reproduzir resultados.
- Preferir padrões compatíveis com o CoteGov: TypeScript, Node.js, pnpm, Next.js, NestJS, Zod, Drizzle e PostgreSQL. Validar versões e dependências antes de adotá-las.
- Fazer a evolução incremental. Não converter o repositório inteiro em monorepo nem adicionar API, autenticação e banco antes de existir um fluxo e requisitos claros para essa etapa.

Referência de arquitetura do CoteGov: [ADR-001 — monorepo e stack](https://github.com/rafaelph-br/cotegov-node/blob/main/docs/01-arquitetura/adr/ADR-001-monorepo-turborepo.md). Consulte também as versões atuais antes de fixar dependências.

## Estado técnico a confirmar

A revisão anterior identificou itens que devem ser confirmados na branch em que o trabalho ocorrer:

- Se os cálculos monetários em `src/engine/calculator.ts` ainda convertem valores para `number` do JavaScript, corrigir para Decimal.js com testes de caracterização e de precisão.
- Verificar associações entre módulos/rubricas e divisores fixos contra a especificação e fixtures; não alterar fórmulas sem evidência e validação.
- Conferir se `package-lock.json` corresponde ao `package.json`. Não migrar para pnpm nem remover o lockfile até planejar e validar a mudança.
- Confirmar licença e titularidade antes de distribuir ou reutilizar código. Não copiar código do CoteGov.

O `STATUS.md` registra três testes aprovados e lista nove cenários do PRD, fixtures oficiais, regime `SEM_DEMO`, regras tributárias por competência e paridade como pendências. A Fase 2 pode avançar com uma fatia de interface que use o contrato atual do motor, desde que não esconda esses limites nem declare cálculos não homologados como definitivos.

## Arquitetura alvo, por etapas

A curto prazo, preservar a estrutura atual e implementar a interface React prevista no status, mantendo o motor reutilizável. Antes de escolher Vite ou Next.js, registrar uma decisão breve considerando compatibilidade com a stack desejada, execução local, implantação e necessidade de renderização no servidor. Como o CoteGov usa Next.js, Next.js é a opção preferencial se não criar custo desproporcional para o estágio atual.

Quando o fluxo exigir persistência e usuários de múltiplos órgãos, evoluir para uma estrutura clara, sem mover o motor até que isso seja necessário:

```text
apps/
  web/                 # interface Next.js
  api/                 # API NestJS, quando a persistência for iniciada
packages/
  domain/              # motor de cálculo puro
  contracts/           # schemas Zod e contratos compartilhados
  db/                  # Drizzle, migrations e contexto do órgão
  auth/                # autenticação/autorização próprias
  documents/            # Excel/PDF, quando priorizados
```

A forma de organizar essa estrutura (monorepo pnpm/Turborepo ou estrutura menor) deve ser decidida junto com a necessidade real de API e persistência. A interface nunca deve acessar o banco diretamente; quando a API for introduzida, toda leitura e escrita passará por ela.

## Isolamento e habilitação de órgãos

Na etapa de backend, implemente organizações, associação usuário-organização, papéis e habilitação do produto. Toda operação deve obter o órgão autorizado do contexto de sessão no servidor.

As tabelas de negócio devem ser isoladas por órgão, com proteção na aplicação e no banco, preferencialmente Row-Level Security no PostgreSQL. Inclua testes de integração demonstrando que um órgão não consegue ler ou alterar dados de outro. Versione planilhas e resultados de modo imutável, registrando snapshots das entradas, parâmetros legais e versão do motor. Essas capacidades são etapa futura: não devem ser simuladas como já existentes na interface.

## Sequência de trabalho atualizada

### Etapa A — Fase 2: interface inicial (próximo marco)

Seguir o próximo marco listado em `STATUS.md`:

1. Implementar o shell da aplicação.
2. Construir o Passo 1 do assistente e o cadastro de postos do Passo 2.
3. Integrar a interface à função pública `calculate`.
4. Exibir o resumo financeiro em tempo real e o acordeão dos módulos.
5. Adicionar um modelo pré-configurado inicial.
6. Preservar acessibilidade, estados de validação e limites ainda não homologados.

Fazer isso em fatias pequenas, sem criar persistência falsa. Se for necessário salvar dados entre sessões ou compartilhar trabalho entre pessoas, parar para definir API, autenticação e armazenamento como uma etapa de arquitetura.

**Critério de saída:** um usuário consegue preencher os dados, calcular, inspecionar os módulos e compreender alertas no ambiente local; comandos de build, typecheck e testes passam.

### Etapa B — fechar lacunas do motor e validar regras

Completar os itens pendentes de Fase 1 conforme os cenários da interface dependerem deles:

- adicionar os nove cenários de aceite do PRD e fixtures oficiais;
- implementar `SEM_DEMO`;
- formalizar regras tributárias por regime e competência, inclusive transições;
- revisar bases de encargos com especialista;
- confirmar arredondamento e paridade com referenciais oficiais.

Cálculos sem homologação devem ser identificados como orientativos, com alertas e fontes visíveis.

**Critério de saída:** cenários cobertos e resultados rastreáveis; regras que exigem especialista ficam explicitamente pendentes.

### Etapa C — API, persistência e segurança

Quando os requisitos de uso persistente/multiusuário estiverem definidos:

- adotar versões compatíveis verificadas de Node, pnpm e dependências;
- decidir se a mudança para monorepo é necessária;
- criar API NestJS, contratos Zod e persistência PostgreSQL/Drizzle;
- implementar autenticação, autorização, habilitação e isolamento por órgão;
- adicionar trilha de auditoria e versionamento imutável de planilhas e cálculos;
- demonstrar isolamento com testes de integração.

**Critério de saída:** fluxo autenticado com dados persistidos e testes provando isolamento entre organizações.

### Etapa D — exportações e operação

- Implementar Excel e PDF/A conforme os requisitos priorizados.
- Validar arquivos no Excel e LibreOffice.
- Preparar migrações, backups, logs, monitoramento e implantação.
- Fazer piloto com dados de teste, revisar segurança e critérios de aceite.

**Critério de saída:** piloto repetível, com exportações verificadas e restauração de dados comprovada.

### Etapa E — funcionalidades de gestão contratual

Repactuação, reajuste, medições, IMR, conta vinculada, aditivos, análise de propostas e exequibilidade são escopo posterior. Cada módulo precisa de especificação, regras, cenários de aceite e decisão própria antes da implementação.

## Prompt recomendado para o próximo trabalho no Codex

```text
Leia as instruções do repositório, o STATUS.md, o PRD, spec-engine.md, schema.md e os arquivos relevantes para a Fase 2. O STATUS.md de 2026-12-11 registra a Fase 0 concluída, a base da Fase 1 concluída com pendências e a interface React da Fase 2 como próximo marco. Confirme esse estado no código atual antes de agir.

Quero avançar o RepactuaGov como sistema independente, sem compartilhar banco, autenticação, sessão ou código privado com o CoteGov. Vamos reaproveitar padrões técnicos compatíveis de sua stack, mas evoluir este repositório incrementalmente.

Nesta tarefa:
1. Inspecione a estrutura atual, scripts, componente de cálculo e testes relevantes à interface.
2. Proponha uma fatia pequena da Fase 2 que possa ser conectada ao calculate atual sem inventar regras de negócio.
3. Se a escolha entre React/Vite e Next.js ainda não estiver documentada, compare brevemente as opções para o estágio atual e registre a recomendação antes de iniciar uma migração estrutural.
4. Implemente somente essa fatia de interface, seguindo o PRD e os cenários existentes. Não reinicie a Fase 0, não reescreva o motor, e não crie API, PostgreSQL, autenticação ou isolamento multi-órgão nesta tarefa.
5. Preserve cálculos e comportamento com testes. Se encontrar uma lacuna de cálculo necessária para a tela, não invente a regra: documente a dependência e mantenha o escopo seguro.

Execute os comandos de validação definidos no repositório. Ao final, informe o que implementou, arquivos alterados, verificações executadas e pendências de homologação ou decisão. Atualize STATUS.md somente com itens realmente concluídos e comprovados.
```

Depois desse incremento, avance para a próxima fatia conforme o `STATUS.md`, mantendo cálculos, homologação e segurança explícitos em cada etapa.
