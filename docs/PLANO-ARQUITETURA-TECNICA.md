# Plano de arquitetura e evolução do RepactuaGov

## Objetivo

Evoluir este repositório para um sistema independente de repactuação de preços, que possa ser contratado e habilitado por órgãos interessados.

A aplicação terá implantação, banco de dados, autenticação e ciclo de versões próprios. A arquitetura deve adotar o padrão tecnológico definido para os sistemas da organização e manter contratos claros para permitir integrações futuras, sem criar dependência de outro produto.

## Ponto de partida: status do projeto

Este plano considera o `STATUS.md` atualizado em **2026-12-11**. Naquela data, o status registrava:

- Fase 0 (especificação, modelo de dados e fixtures): concluída.
- Fase 1 (motor TypeScript, Decimal.js, validações e testes): base concluída, com pendências de cenários, fixtures e homologação.
- Fase 2 (interface React, assistente, modelos e PCFP em acordeão): pendente e indicada como próximo marco.
- Backend, PostgreSQL, autenticação, isolamento por organização, versionamento e auditoria: ainda pendentes.
- Exportações e módulos de gestão contratual: ainda pendentes.

Não reinicie etapas concluídas nem trate o motor como inexistente. Antes de cada tarefa, confira o `STATUS.md` atual e reconcilie qualquer divergência com o código e os testes. O status é uma fotografia do projeto e precisa ser confirmado.

## Padrão tecnológico desejado

Adotar, onde fizer sentido para este produto, a seguinte stack:

- Node.js 26 e TypeScript estrito.
- pnpm para dependências e scripts; Turborepo quando a estrutura realmente justificar um monorepo.
- Next.js para a aplicação web.
- NestJS para a API quando o backend for necessário.
- Zod para validação e contratos compartilhados; OpenAPI para documentar a API.
- PostgreSQL e Drizzle ORM para persistência.
- Decimal.js para cálculos monetários.
- Vitest para testes unitários e de integração; Playwright para testes de fluxos da interface.
- Docker Compose para o ambiente local, quando houver serviços como banco de dados.
- Autenticação própria, com suporte a OIDC/SSO como possibilidade de integração futura.

Confirme versões compatíveis entre si antes de adicioná-las. Não faça uma migração estrutural grande apenas para adotar ferramentas: introduza cada parte junto com uma entrega funcional.

## Decisões arquiteturais

- Manter implantação, domínio, autenticação e PostgreSQL próprios.
- Não compartilhar banco, tabelas, migrations, credenciais ou sessão com sistemas externos.
- Administrar inicialmente a habilitação de organizações dentro do próprio produto.
- Desenhar integrações futuras por contratos versionados e mecanismos padrão, como API e OIDC/SSO, somente quando houver requisito concreto.
- Resolver organização e permissões no servidor a partir da sessão. Nunca confiar em identificador de órgão enviado pelo navegador como prova de autorização.
- Preservar o motor como domínio puro, determinístico e sem I/O.
- Manter fonte, vigência e versão de parâmetros legais. Não inventar regras nem apresentar cálculos sem homologação como definitivos.
- Usar Decimal.js em todo cálculo monetário, incluindo agregações, e manter dados suficientes para reproduzir resultados.
- Evoluir incrementalmente, preservando comportamento com testes antes de refatorar cálculos.

## Estado técnico a confirmar

A revisão anterior identificou itens que devem ser confirmados na branch de trabalho:

- Se os cálculos monetários em `src/engine/calculator.ts` ainda convertem valores para `number` do JavaScript, corrigir para Decimal.js com testes de caracterização e precisão.
- Verificar associações entre módulos/rubricas e divisores fixos contra a especificação e fixtures; não alterar fórmulas sem evidência e validação.
- Conferir se `package-lock.json` corresponde ao `package.json`. Planejar a migração para pnpm e só remover o lockfile antigo depois de validar a instalação e os comandos.
- Confirmar licença e titularidade antes de distribuir ou reutilizar código.

O `STATUS.md` registra três testes aprovados e lista nove cenários do PRD, fixtures oficiais, regime `SEM_DEMO`, regras tributárias por competência e paridade como pendências. A Fase 2 pode avançar com uma fatia de interface que use o contrato atual do motor, sem esconder esses limites nem declarar cálculos não homologados como definitivos.

## Arquitetura alvo, por etapas

No curto prazo, preservar o motor atual e implementar a interface prevista no status. Next.js é a opção desejada para a aplicação web, desde que uma verificação inicial confirme que a adoção é proporcional ao estágio e não descarta trabalho útil existente.

Quando o fluxo exigir persistência e usuários de múltiplos órgãos, evoluir para uma estrutura clara:

```text
apps/
  web/                 # Next.js: interface do usuário
  api/                 # NestJS: API, quando necessária
packages/
  domain/              # motor puro de cálculo
  contracts/           # schemas Zod e contratos compartilhados
  db/                  # Drizzle, migrations e contexto do órgão
  auth/                # autenticação e autorização próprias
  documents/            # Excel/PDF, quando priorizados
```

A adoção de monorepo pnpm/Turborepo deve ocorrer quando a API e os pacotes compartilhados justificarem essa estrutura. A interface não acessa o banco diretamente: toda leitura e escrita persistida passa pela API.

## Isolamento e habilitação de órgãos

Na etapa de backend, implementar organizações, associação usuário-organização, papéis e habilitação do produto. Toda operação deve obter o órgão autorizado do contexto de sessão no servidor.

As tabelas de negócio devem ser isoladas por órgão, com proteção na aplicação e no banco, preferencialmente Row-Level Security no PostgreSQL. Incluir testes de integração demonstrando que um órgão não consegue ler ou alterar dados de outro. Versionar planilhas e resultados de forma imutável, registrando snapshots das entradas, parâmetros legais e versão do motor. Não simular essas capacidades na interface antes de implementá-las.

## Sequência de trabalho atualizada

### Etapa A — Fase 2: interface inicial

Seguir o próximo marco listado em `STATUS.md`:

1. Implementar o shell da aplicação.
2. Construir o Passo 1 do assistente e o cadastro de postos do Passo 2.
3. Integrar a interface à função pública `calculate`.
4. Exibir o resumo financeiro em tempo real e o acordeão dos módulos.
5. Adicionar um modelo pré-configurado inicial.
6. Preservar acessibilidade, validação e limites ainda não homologados.

Fazer isso em fatias pequenas, sem criar persistência falsa. Se for necessário salvar dados entre sessões ou compartilhar trabalho entre pessoas, definir API, autenticação e armazenamento como etapa de arquitetura.

**Critério de saída:** um usuário consegue preencher dados, calcular, inspecionar os módulos e compreender alertas no ambiente local; build, verificação de tipos e testes passam.

### Etapa B — fechar lacunas do motor e validar regras

Completar os itens pendentes da Fase 1 conforme os cenários da interface dependerem deles:

- adicionar os nove cenários de aceite do PRD e fixtures oficiais;
- implementar `SEM_DEMO`;
- formalizar regras tributárias por regime e competência, inclusive transições;
- revisar bases de encargos com especialista;
- confirmar arredondamento e paridade com referenciais oficiais.

Cálculos sem homologação devem ser identificados como orientativos, com alertas e fontes visíveis.

**Critério de saída:** cenários cobertos e resultados rastreáveis; regras que exigem especialista ficam explicitamente pendentes.

### Etapa C — API, persistência e segurança

Quando os requisitos de uso persistente e multiusuário estiverem definidos:

- adotar versões compatíveis verificadas de Node.js, pnpm e dependências;
- decidir se a mudança para monorepo é necessária;
- criar API NestJS, contratos Zod/OpenAPI e persistência PostgreSQL/Drizzle;
- implementar autenticação, autorização, habilitação e isolamento por órgão;
- adicionar trilha de auditoria e versionamento imutável de planilhas e cálculos;
- demonstrar isolamento com testes de integração.

**Critério de saída:** fluxo autenticado com dados persistidos e testes que provam isolamento entre organizações.

### Etapa D — exportações e operação

- Implementar Excel e PDF/A conforme os requisitos priorizados.
- Validar arquivos no Excel e LibreOffice.
- Preparar migrations, backups, logs, monitoramento e implantação.
- Fazer piloto com dados de teste e revisar segurança e critérios de aceite.

**Critério de saída:** piloto repetível, exportações verificadas e restauração de dados comprovada.

### Etapa E — funcionalidades de gestão contratual

Repactuação, reajuste, medições, IMR, conta vinculada, aditivos, análise de propostas e exequibilidade são escopo posterior. Cada módulo precisa de especificação, regras, cenários de aceite e decisão própria antes da implementação.

## Prompt recomendado para o próximo trabalho no Codex

```text
Leia as instruções do repositório, o STATUS.md, o PRD, spec-engine.md, schema.md e os arquivos relevantes para a Fase 2. O STATUS.md de 2026-12-11 registra a Fase 0 concluída, a base da Fase 1 concluída com pendências e a interface da Fase 2 como próximo marco. Confirme esse estado no código atual antes de agir.

Este produto deve ser independente, com implantação, autenticação e banco próprios. Siga o padrão tecnológico definido neste plano, sem criar dependência de sistemas externos nem integrações nesta tarefa.

Nesta tarefa:
1. Inspecione a estrutura atual, scripts, motor de cálculo e testes relevantes à interface.
2. Proponha uma fatia pequena da Fase 2 conectada ao calculate atual, sem inventar regras de negócio.
3. Se a adoção de Next.js ou uma migração estrutural ainda não estiver decidida no repositório, compare brevemente as opções e registre a recomendação antes de migrar.
4. Implemente somente essa fatia da interface, seguindo o PRD e os cenários existentes. Não reinicie a Fase 0, não reescreva o motor e não crie API, PostgreSQL, autenticação ou isolamento multi-órgão nesta tarefa.
5. Preserve cálculos e comportamento com testes. Se uma lacuna do motor impedir a interface, não invente a regra: documente a dependência e mantenha o escopo seguro.

Execute os comandos de validação definidos no repositório. Ao final, informe o que implementou, arquivos alterados, verificações executadas e pendências de homologação ou decisão. Atualize STATUS.md somente com itens realmente concluídos e comprovados.
```

Depois desse incremento, avance uma fatia por vez conforme o `STATUS.md`, mantendo cálculos, homologação, segurança e integração futura explícitos nas decisões.
