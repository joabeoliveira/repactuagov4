# Plano de arquitetura e evolução do RepactuaGov

## Objetivo

Evoluir este repositório para um sistema independente de repactuação de preços, que possa ser contratado e habilitado por órgãos interessados.

A aplicação terá implantação, banco de dados, autenticação e ciclo de versões próprios. A arquitetura deve adotar o padrão tecnológico definido para os sistemas da organização e manter contratos claros para permitir integrações futuras, sem criar dependência de outro produto.

## Ponto de partida: status do projeto

Este plano considera o `STATUS.md` atualizado em **2026-12-12**. Naquela data, o status registrava:

- Fase 0 (especificação, modelo de dados e fixtures): concluída.
- Fase 1 (motor TypeScript, Decimal.js, validações e testes): base concluída, com pendências de cenários, fixtures e homologação.
- Fase 2 (interface inicial Next.js, assistente DEMO e PCFP em acordeão): primeira fatia implementada; etapas de insumos, auditoria e exportação seguem pendentes.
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

- A consolidação por posto em `src/engine/calculator.ts` foi corrigida para usar Decimal.js, quantidade e fator de cada posto; manter a cobertura de regressão ao evoluir o motor.
- Verificar associações entre módulos/rubricas e divisores fixos contra a especificação e fixtures; não alterar fórmulas sem evidência e validação.
- Conferir se `package-lock.json` corresponde ao `package.json`. Planejar a migração para pnpm e só remover o lockfile antigo depois de validar a instalação e os comandos.
- Confirmar licença e titularidade antes de distribuir ou reutilizar código.

O `STATUS.md` registra quatro testes aprovados e lista nove cenários do PRD, fixtures oficiais, regime `SEM_DEMO`, regras tributárias por competência e paridade como pendências. A interface inicial usa o contrato atual do motor, sem esconder esses limites nem declarar cálculos não homologados como definitivos.

## Arquitetura alvo, por etapas

No curto prazo, preservar o motor atual e evoluir a interface inicial Next.js já implementada, sem descartar o trabalho existente no motor. O pacote atual usa npm e seu lockfile; uma migração para pnpm deve ocorrer somente se a estrutura passar a justificar um workspace.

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

## Implantação no EasyPanel

O repositório agora contém a interface inicial Next.js, um `Dockerfile` multi-stage e o endpoint `/api/health`, permitindo uma implantação de protótipo como serviço App no EasyPanel. Essa implantação não é produção: ainda faltam autenticação, persistência e backend, e os parâmetros exibidos são demonstrativos e não homologados.

Para essa implantação:

- Publicar a aplicação web como um serviço **App** do EasyPanel, conectado ao repositório e construído a partir de um `Dockerfile` versionado. Usar Docker Compose somente quando houver mais de um container que precise ser implantado junto.
- Criar uma imagem de produção reproduzível, usando o lockfile confirmado do projeto, build em estágio separado e execução como usuário não privilegiado.
- A aplicação deve escutar em `0.0.0.0` e aceitar a porta interna por `PORT` (com padrão documentado, por exemplo `3000`). Configurar o domínio no EasyPanel para encaminhar tráfego à mesma porta; domínio, HTTPS e redirecionamentos ficam sob configuração do painel.
- Usar o endpoint de saúde HTTP `/api/health` no healthcheck do container. Quando houver dependências externas, distinguir a saúde do processo da disponibilidade dessas dependências.
- Configurar variáveis e segredos no ambiente do EasyPanel; manter somente nomes e exemplos não secretos em `.env.example`. Não incluir segredos na imagem, no repositório ou nos logs de build.
- Quando PostgreSQL for introduzido, executá-lo como serviço privado, sem publicar sua porta para a Internet. Conectar a aplicação pela rede interna usando `DATABASE_URL`, manter os dados em volume persistente e configurar/testar backups e restauração.
- Persistir uploads e documentos gerados em volume ou armazenamento externo, nunca apenas no filesystem efêmero do container.
- Se usar Compose, evitar `container_name` e portas de host publicadas para tráfego HTTP; configurar domínio e TLS no EasyPanel e declarar volumes persistentes para dados que precisem sobreviver a recriações.

Referências: [serviço App](https://easypanel.io/docs/services/app) e [serviço Compose](https://easypanel.io/docs/services/compose) na documentação do EasyPanel.

## Isolamento e habilitação de órgãos

Na etapa de backend, implementar organizações, associação usuário-organização, papéis e habilitação do produto. Toda operação deve obter o órgão autorizado do contexto de sessão no servidor.

As tabelas de negócio devem ser isoladas por órgão, com proteção na aplicação e no banco, preferencialmente Row-Level Security no PostgreSQL. Incluir testes de integração demonstrando que um órgão não consegue ler ou alterar dados de outro. Versionar planilhas e resultados de forma imutável, registrando snapshots das entradas, parâmetros legais e versão do motor. Não simular essas capacidades na interface antes de implementá-las.

## Sequência de trabalho atualizada

### Etapa A — Fase 2: interface inicial

A primeira fatia está implementada: shell Next.js, parâmetros DEMO no Passo 1, cadastro de postos no Passo 2, integração com `calculate`, resumo financeiro em tempo real, acordeão dos módulos e um modelo inicial sem valores legais homologados. A imagem Docker e o endpoint de saúde permitem publicar este protótipo no EasyPanel.

Continuar a Fase 2 em fatias pequenas: implementar edição de insumos no Passo 3 e auditoria orientativa no Passo 4; ampliar os modelos somente com regras e fontes verificadas. Não criar persistência falsa. Se for necessário salvar dados entre sessões ou compartilhar trabalho entre pessoas, definir API, autenticação e armazenamento como etapa de arquitetura.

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
- Preparar migrations, backups, logs e monitoramento.
- Implantar a aplicação no EasyPanel com domínio HTTPS, healthcheck, configuração externa e persistência verificada.
- Fazer piloto com dados de teste e revisar segurança e critérios de aceite.

**Critério de saída:** piloto repetível no EasyPanel, exportações verificadas, healthcheck funcional e restauração de dados comprovada.

### Etapa E — funcionalidades de gestão contratual

Repactuação, reajuste, medições, IMR, conta vinculada, aditivos, análise de propostas e exequibilidade são escopo posterior. Cada módulo precisa de especificação, regras, cenários de aceite e decisão própria antes da implementação.

## Prompt recomendado para o próximo trabalho no Codex

```text
Leia as instruções do repositório, o STATUS.md, o PRD, spec-engine.md, schema.md e os arquivos relevantes para a Fase 2. O STATUS.md de 2026-12-12 registra a interface inicial Next.js (passos 1 e 2) implementada e as etapas seguintes ainda pendentes. Confirme esse estado no código atual antes de agir.

Este produto deve ser independente, com implantação, autenticação e banco próprios. Siga o padrão tecnológico definido neste plano, sem criar dependência de sistemas externos nem integrações nesta tarefa.

Nesta tarefa:
1. Inspecione a estrutura Next.js, scripts, motor de cálculo e testes relevantes à próxima etapa.
2. Proponha uma fatia pequena da Fase 2 conectada ao calculate atual, sem inventar regras de negócio.
3. Implemente somente essa fatia na aplicação Next.js existente, seguindo o PRD e os cenários disponíveis. Não reinicie a Fase 0, não reescreva o motor e não crie API, PostgreSQL, autenticação ou isolamento multi-órgão nesta tarefa.
5. Preserve cálculos e comportamento com testes. Se uma lacuna do motor impedir a interface, não invente a regra: documente a dependência e mantenha o escopo seguro.

Execute os comandos de validação definidos no repositório. Ao final, informe o que implementou, arquivos alterados, verificações executadas e pendências de homologação ou decisão. Atualize STATUS.md somente com itens realmente concluídos e comprovados.
```

Depois desse incremento, avance uma fatia por vez conforme o `STATUS.md`, mantendo cálculos, homologação, segurança e integração futura explícitos nas decisões.
