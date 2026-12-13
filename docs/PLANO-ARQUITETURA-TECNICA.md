# Plano de arquitetura e evolução do RepactuaGov

## Objetivo

Evoluir este repositório para um sistema independente de repactuação de preços, que possa ser contratado e habilitado por órgãos interessados.

A aplicação terá implantação, banco de dados, autenticação e ciclo de versões próprios. A arquitetura deve adotar o padrão tecnológico definido para os sistemas da organização e manter contratos claros para permitir integrações futuras, sem criar dependência de outro produto.

## Ponto de partida: status do projeto

Este plano considera o `STATUS.md` atualizado em **2026-12-12**. Naquela data, o status registrava:

- Fase 0 (especificação, modelo de dados e fixtures): concluída.
- Fase 1 (motor TypeScript, Decimal.js, validações e testes): base concluída, com pendências de cenários, fixtures e homologação.
- Fase 2 (interface inicial Next.js, assistente DEMO, etapas de insumos e ajuda contextual): fatia implementada; ampliar modelos e responsividade continua pendente.
- Backend Next.js/PostgreSQL, autenticação, cotas e snapshots versionados por usuário: MVP local implementado. Isolamento por organização e auditoria de eventos continuam pendentes.
- Auditoria orientativa: parcial. Exportação XLSX integrada à rota `POST /api/export/xlsx` e ao botão **Baixar Excel**, em sete abas; validação em Excel/LibreOffice e PDF/A continuam pendentes.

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

O repositório contém a interface Next.js, um `Dockerfile` multi-stage, `/api/health`, autenticação e PostgreSQL. Há persistência explícita por usuário de snapshots versionados, com arquivamento lógico. O protótipo ainda não está pronto para produção: faltam isolamento por organização, operação/backups comprovados, auditoria completa e validação das regras; os parâmetros são demonstrativos e não homologados.

Para essa implantação:

- Publicar a aplicação web como um serviço **App** do EasyPanel, conectado ao repositório e construído a partir de um `Dockerfile` versionado. Usar Docker Compose somente quando houver mais de um container que precise ser implantado junto.
- Criar uma imagem de produção reproduzível, usando o lockfile confirmado do projeto, build em estágio separado e execução como usuário não privilegiado.
- A aplicação deve escutar em `0.0.0.0` e aceitar a porta interna por `PORT` (com padrão documentado, por exemplo `3000`). Configurar o domínio no EasyPanel para encaminhar tráfego à mesma porta; domínio, HTTPS e redirecionamentos ficam sob configuração do painel.
- Usar o endpoint de saúde HTTP `/api/health` no healthcheck do container. Quando houver dependências externas, distinguir a saúde do processo da disponibilidade dessas dependências.
- Configurar variáveis e segredos no ambiente do EasyPanel; manter somente nomes e exemplos não secretos em `.env.example`. Não incluir segredos na imagem, no repositório ou nos logs de build.
- PostgreSQL local já é usado pelo MVP. Em produção, executá-lo como serviço privado, sem publicar sua porta para a Internet. Conectar a aplicação pela rede interna usando `DATABASE_URL`, manter os dados em volume persistente e configurar/testar backups e restauração.
- Persistir uploads e documentos gerados em volume ou armazenamento externo, nunca apenas no filesystem efêmero do container.
- Se usar Compose, evitar `container_name` e portas de host publicadas para tráfego HTTP; configurar domínio e TLS no EasyPanel e declarar volumes persistentes para dados que precisem sobreviver a recriações.

Referências: [serviço App](https://easypanel.io/docs/services/app) e [serviço Compose](https://easypanel.io/docs/services/compose) na documentação do EasyPanel.

## Isolamento e habilitação de órgãos

O MVP atual isola planilhas pelo proprietário obtido da sessão no servidor, sem aceitar o ID do usuário como prova de autorização. Ainda é necessário implementar organizações, associação usuário-organização, papéis e habilitação do produto. Toda operação futura deve obter o órgão autorizado do contexto da sessão no servidor.

As tabelas de negócio devem ser isoladas por órgão, com proteção na aplicação e no banco, preferencialmente Row-Level Security no PostgreSQL. Incluir testes de integração demonstrando que um órgão não consegue ler ou alterar dados de outro. O MVP já grava explicitamente snapshots imutáveis por usuário, com entradas, dados auxiliares e versão do motor; isso não substitui isolamento por organização, auditoria de eventos, hash de exportação ou política de retenção. Não simular essas capacidades na interface antes de implementá-las.

## Sequência de trabalho atualizada

### Etapa A — Fase 2: interface inicial

Estão implementados: parâmetros DEMO no Passo 1, cadastro de postos no Passo 2, edição de insumos por abas no Passo 3, auditoria parcial no Passo 4, integração com `calculate`, resumo financeiro, ajuda contextual de IA com aceite explícito, login e persistência opcional de snapshots versionados por usuário. Os parâmetros continuam sem homologação.

Continuar a Fase 2 em fatias pequenas: ampliar responsividade e estados completos; completar auditoria priorizada; implementar modelos somente com regras e fontes verificadas. Salvamento de versões é explícito; rascunhos não salvos não persistem. O compartilhamento entre pessoas/órgãos ainda requer desenho de permissões e isolamento organizacional.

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

Para evoluir o MVP atual para uso multi-organizacional:

- adotar versões compatíveis verificadas de Node.js, pnpm e dependências;
- decidir se a mudança para monorepo é necessária;
- decidir se a API Next.js atual deve evoluir ou se há justificativa para NestJS, e avaliar contratos Zod/OpenAPI e Drizzle;
- implementar associação de usuários, autorização, habilitação e isolamento por órgão;
- adicionar trilha de auditoria; preservar a implementação atual de versionamento imutável por usuário e evoluí-la para organização;
- demonstrar isolamento com testes de integração.

**Critério de saída:** fluxo autenticado com dados persistidos e testes que provam isolamento entre organizações.

### Etapa D — exportações e operação

- Validar o XLSX gerado pela rota e ação de download no Excel e LibreOffice.
- Implementar PDF/A conforme os requisitos priorizados.
- Validar arquivos no Excel e LibreOffice.
- Preparar migrations, backups, logs e monitoramento.
- Implantar a aplicação no EasyPanel com domínio HTTPS, healthcheck, configuração externa e persistência verificada.
- Fazer piloto com dados de teste e revisar segurança e critérios de aceite.

**Critério de saída:** piloto repetível no EasyPanel, exportações verificadas, healthcheck funcional e restauração de dados comprovada.

### Etapa E — funcionalidades de gestão contratual

Repactuação, reajuste, medições, IMR, conta vinculada, aditivos, análise de propostas e exequibilidade são escopo posterior. Cada módulo precisa de especificação, regras, cenários de aceite e decisão própria antes da implementação.

## Próxima execução

Use `STATUS.md` como fotografia inicial, mas confirme sempre o estado no código, nos testes e no Git. A próxima rodada deve priorizar a validação de acesso e versões por proprietário, validar o XLSX no Excel/LibreOffice e testar OpenAI/DeepSeek em sessão autenticada. Chamadas reais aos provedores falharam nesta execução com `fetch failed` devido à restrição de rede do ambiente. Gemini permanece desabilitado até decisão explícita. Não trate preço, regra legal, CCT ou fonte como verificados sem conferência adequada. Preserve alterações locais e não faça commit/push sem autorização.
