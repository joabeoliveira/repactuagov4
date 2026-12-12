# Plano para evoluir o RepactuaGov com uma stack independente

## Objetivo

Transformar este repositório em um sistema de repactuação de preços independente, que possa ser contratado e habilitado por órgãos interessados sem exigir alterações no CoteGov.

O RepactuaGov terá seu próprio deploy, banco de dados, autenticação, domínio e ciclo de versões. A adoção da stack do CoteGov significa reaproveitar escolhas e padrões técnicos, não importar código interno nem acoplar os sistemas.

## Decisões de arquitetura

- Manter o RepactuaGov como aplicação e repositório independentes.
- Usar PostgreSQL próprio. Não compartilhar banco, tabelas, migrations, credenciais ou sessão com o CoteGov.
- Manter autenticação própria no primeiro momento. Cada órgão é provisionado e habilitado neste sistema.
- Associar, se necessário, o órgão a um identificador externo do CoteGov, sem depender dele para funcionar.
- Resolver organização e permissões no servidor a partir da sessão. Nunca aceitar do navegador um identificador de órgão como prova de autorização.
- Planejar SSO/OIDC e sincronização de habilitação como integrações futuras, com contrato explícito, quando houver necessidade real.
- Reutilizar padrões públicos da stack: TypeScript, monorepo pnpm/Turborepo, Next.js, NestJS, Zod, Drizzle ORM e PostgreSQL. Não copiar pacotes privados ou módulos do CoteGov.
- Preservar o motor de cálculo como domínio puro, determinístico e sem I/O. Toda regra legal ou percentual deve vir de parâmetros versionados e vigentes, não de constantes escondidas no código.
- Usar Decimal.js para cálculos monetários e manter snapshots dos parâmetros e da versão do motor usados em cada cálculo.

Referência pública para conferir compatibilidade de versões e decisões do monorepo: [ADR-001 do CoteGov](https://github.com/rafaelph-br/cotegov-node/blob/main/docs/01-arquitetura/adr/ADR-001-monorepo-turborepo.md). Confirme as versões atuais antes de fixá-las neste projeto.

## Situação observada do repositório

A revisão inicial indicou que o repositório contém principalmente um motor TypeScript de cálculo. Interface de produção, API, PostgreSQL, autenticação, isolamento entre órgãos, trilha de auditoria e exportações ainda precisam ser implementados ou confirmados.

Também foram identificados pontos para validar antes de ampliar o sistema:

- Há poucos testes para cobrir os cenários de aceite do produto.
- A consolidação de valores em `src/engine/calculator.ts` aparenta converter valores para `number` do JavaScript; isso pode perder precisão monetária. Verifique e, se confirmado, substitua por Decimal.js de ponta a ponta nos cálculos.
- A associação de módulos/rubricas e divisores fixos deve ser comparada com a especificação e exemplos homologados antes de refatorar.
- O `package-lock.json` observado parece não corresponder plenamente ao `package.json`. Escolha pnpm como gerenciador e gere um lockfile consistente, removendo o lockfile antigo somente após confirmar a migração.
- Confirme a licença e a titularidade do código deste repositório antes de reutilizar ou distribuir componentes. Não copie código do CoteGov; use apenas padrões arquiteturais compatíveis.

Esses itens são pontos de partida para auditoria; confira o estado atual da branch antes de agir.

## Estrutura-alvo sugerida

Comece com o menor monorepo que permita entregar um fluxo vertical completo. Não crie serviços ou pacotes sem uma necessidade demonstrada.

```text
apps/
  web/                 # Next.js: interface do usuário
  api/                 # NestJS: autenticação, autorização e API
packages/
  domain/              # motor puro de repactuação e cálculos
  contracts/           # schemas Zod e contratos da API
  db/                  # Drizzle, migrations e acesso tenant-aware
  auth/                # autenticação e autorização próprias
  ui/                  # componentes compartilhados, se houver mais de um consumidor
  documents/           # geração de planilhas e documentos, quando implementada
```

A interface não acessa o banco. Toda leitura e escrita passam pela API. A API é responsável por autenticação, autorização, contexto do órgão e validação dos contratos.

## Isolamento e habilitação de órgãos

Para a primeira versão, implemente uma tabela de organizações e uma associação explícita entre usuários e organizações, com papéis claros. Registre também a habilitação do produto por organização. Um operador autorizado pode ativar ou suspender o acesso no próprio sistema.

Toda tabela de negócio deve carregar o contexto do órgão e ter proteção validada no banco, preferencialmente com Row-Level Security no PostgreSQL. Cada operação deve executar sob o contexto do órgão autenticado. Inclua testes de integração que demonstrem que uma organização não consegue ler ou alterar dados de outra.

Caso exista integração com o CoteGov, guarde o identificador externo em campo próprio e trate-o como referência de integração, não como chave de autorização. A indisponibilidade do CoteGov não deve impedir o uso normal do RepactuaGov.

## Fases e critérios para avançar

### Fase 0 — Auditoria do estado atual

- Ler especificações, cenários, status e código existentes.
- Confirmar licença, titularidade, scripts, lockfile e comandos que realmente passam.
- Mapear regras de cálculo, parâmetros legais, lacunas e dúvidas de homologação.
- Produzir um plano curto de migração compatível com o estado encontrado.
- Não remover código nem alterar resultados do motor sem testes de caracterização.

**Saída:** inventário verificável e plano aprovado pelos testes existentes.

### Fase 1 — Confiabilidade do domínio

- Cobrir os cenários de aceite do motor com testes identificados por código do cenário.
- Usar Decimal.js em todo caminho de cálculo monetário, inclusive agregações e consolidações.
- Tornar explícitos entradas, competência, regime, parâmetros legais e arredondamentos.
- Registrar fontes, versões e vigências dos parâmetros usados no cálculo.
- Criar fixtures homologáveis para casos típicos, limites e exceções.

**Saída:** cálculos determinísticos, reproduzíveis e cobertos por cenários representativos.

### Fase 2 — Base da aplicação e acesso

- Adotar Node.js e pnpm nas versões compatíveis verificadas; organizar workspace com Turborepo se justificar a estrutura.
- Criar API NestJS, contratos Zod e persistência PostgreSQL/Drizzle.
- Implementar organização, usuários, papéis, habilitação e auditoria.
- Aplicar isolamento por órgão no servidor e no banco.
- Versionar planilhas e resultados de forma imutável, mantendo snapshot de entradas, parâmetros e versão do motor.

**Saída:** API autenticada com testes de autorização e isolamento entre organizações.

### Fase 3 — Fluxo vertical na interface

- Criar interface Next.js que consome apenas a API.
- Entregar um fluxo completo pequeno: criar planilha, informar dados, validar, calcular, revisar e consultar versões anteriores.
- Exibir fórmulas, parâmetros, alertas e fontes de forma compreensível.
- Tratar estados vazios, erros de validação e ausência de habilitação do órgão.

**Saída:** um órgão de teste consegue concluir o fluxo sem acesso direto ao banco.

### Fase 4 — Documentos e operação

- Implementar importação/exportação de planilhas e geração de documentos conforme os requisitos priorizados.
- Validar arquivos, registrar operações e proteger dados sensíveis.
- Preparar logs, backups, migrações, monitoramento e instruções de implantação.
- Fazer piloto com dados de teste e revisar critérios de segurança e aceite.

**Saída:** piloto repetível, com restauração de dados e trilha de auditoria verificadas.

## Prompt inicial para colar no Codex

```text
Leia primeiro as instruções do repositório (AGENTS.md, se existir), o README, STATUS.md, as especificações e os scripts atuais. Estamos transformando este repositório em um sistema de repactuação independente, que pode ser habilitado por órgão, sem alterar nem depender do CoteGov.

Antes de editar:
1. Faça um inventário da estrutura, comandos, testes, licença, lockfiles e estado do motor de cálculo.
2. Confira os cenários de aceite e compare-os com a implementação atual.
3. Inspecione especialmente src/engine/calculator.ts: confirme se há conversões monetárias para Number, divisores ou associações fixos; não presuma que os problemas citados continuam presentes.
4. Apresente um plano por etapas e liste dúvidas de regra legal ou de negócio. Não invente nem homologue parâmetros jurídicos.

Diretrizes:
- Aplicação, deploy, autenticação e PostgreSQL próprios; sem compartilhar banco, sessão ou código interno do CoteGov.
- Reutilize padrões arquiteturais compatíveis: TypeScript, pnpm/Turborepo, Next.js, NestJS, Zod, Drizzle e PostgreSQL, após confirmar compatibilidade das versões.
- Motor de domínio puro, determinístico e sem I/O. Use Decimal.js em todo cálculo monetário.
- Planeje isolamento forte por órgão, autorização no servidor, trilha de auditoria e versionamento imutável de entradas, parâmetros e resultados.
- A habilitação inicial do órgão pode ser administrada no próprio sistema. Integração/SSO com CoteGov é futura e opcional.
- Não copie código nem crie dependência de pacotes privados do CoteGov.
- Preserve o comportamento atual com testes de caracterização antes de refatorar cálculos.
- Faça uma entrega vertical pequena; não tente criar toda a plataforma de uma vez.

Nesta primeira tarefa, execute apenas a Fase 0: audite e documente o estado encontrado, proponha a sequência técnica e acrescente testes de caracterização somente se forem necessários para registrar comportamento existente. Não implemente API, banco, autenticação ou interface ainda. Não altere regras de cálculo sem especificação e evidência. Ao final, informe arquivos lidos/alterados, verificações executadas e pendências que dependem de decisão humana.
```

Depois da Fase 0, peça ao Codex uma fase por vez, sempre vinculando o trabalho aos cenários de aceite e exigindo evidência de testes antes de marcar algo como concluído.
