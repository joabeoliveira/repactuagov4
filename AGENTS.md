# Instruções para Codex — RepactuaGov

## Objetivo

Ao trabalhar na interface, mantenha uma identidade visual institucional, serena e precisa, tomando o CoteGov como referência de acabamento e experiência. Adapte os padrões ao trabalho de elaborar planilhas de custos, analisar valores e acompanhar repactuações. Não replique telas ou navegação do CoteGov sem necessidade do produto.

## Fonte visual de referência

A referência é o sistema visual do CoteGov, especialmente sua paleta clara, tipografia Geist, hierarquia visual, uso comedido de azul, superfícies limpas, espaçamento consistente, acessibilidade e estados completos. Este arquivo é autossuficiente: aplique os valores abaixo sem depender de acesso ao repositório do CoteGov.

### Tokens de interface

Defina tokens semânticos em `src/app/globals.css` e use-os em componentes. Evite cores, raios, sombras e espaçamentos avulsos espalhados pela aplicação.

- Fundo da página: `#F4F6F9`.
- Superfície de cards e controles: `#FFFFFF`.
- Texto principal: `#0D1526`.
- Texto secundário: `#626C7D`.
- Azul primário: `#2459E8`; hover `#1D4ED0`; pressionado `#1A44B8`; texto sobre azul `#FFFFFF`.
- Superfície secundária e ativa: `#F1F3F7`.
- Superfície sutil: `#F8F9FB`.
- Borda principal: `#E7EAF0`; divisória sutil: `#EEF0F4`; borda de controle: `#E1E5EC`.
- Sucesso: texto `#0F7A49`, fundo `#E5F7EE`.
- Atenção: texto `#A35F00`, fundo `#FFF4E0`.
- Erro: texto `#C42B2B`, fundo `#FDECEC`.
- Informação: texto `#0369A1`, fundo `#F0F9FF`.
- Tipografia: Geist quando já estiver disponível localmente; Geist Mono para valores financeiros, quantidades e identificadores. Não dependa de carregamento de fontes de terceiros em runtime. Antes de adicionar dependências, confira a compatibilidade e prefira fonte local.
- Tamanhos de referência: título de tela 26 px/600; título de seção 15 px/600; corpo 14 px; rótulo 13 px/500; metadado 12–13 px.
- Raios: controles 10 px; cards 16 px. Borda fina e sombra de card discreta (`0 1px 2px rgb(13 21 38 / 0.04)`).
- Controles com altura aproximada de 42 px e botões de 40 px; preserve alvos de toque de pelo menos 44 px em telas pequenas.

Mantenha a paleta clara como padrão. Não introduza gradientes, neon, fundos escuros extensos, ilustrações decorativas, emojis ou múltiplas cores de destaque. Azul é a cor de ação; tons de estado têm uso semântico e moderado. Não use cor como único indicador: status também precisa de texto e, quando útil, ícone.

## Diretrizes de experiência para este produto

- Preserve o assistente de etapas para configuração/cálculo e o resumo financeiro ao lado em telas largas. São adequados ao fluxo atual; não os troque por uma sidebar de módulos do CoteGov.
- Organize cada etapa em uma tarefa clara. Mostre etapa atual, etapas concluídas e próximas ações; permita voltar sem perder os dados da sessão.
- Mantenha o resumo financeiro visível durante a edição em telas largas, com hierarquia clara entre total, posto e módulos. Em telas estreitas, coloque-o em posição útil sem cobrir o formulário.
- Exiba valores monetários em formato brasileiro (`R$ 1.234,56`), alinhados e com algarismos tabulares. Diferencie total, subtotais e valores auxiliares por tipografia e espaçamento, não por muitas cores.
- Use uma ação primária por tela/etapa. Ações secundárias devem ser discretas; remoção ou perda de dados exige confirmação quando aplicável.
- Todos os campos precisam de rótulos persistentes, unidades e instruções específicas quando a informação puder ser ambígua. Placeholders são exemplos, não rótulos.
- Implemente estados vazios, carregamento, erro, validação e desabilitado com explicação e próximo passo claro.
- Preserve e deixe legível o aviso de que os valores/parâmetros são demonstrativos e não homologados. Nunca apresente estimativas como valores legais definitivos.
- Identifique claramente quando os dados são apenas da sessão e não persistem entre visitas. Não sugira salvamento, exportação, autenticação ou integração se a função não existir.
- Use português do Brasil e os nomes de domínio já definidos no produto. Não altere rótulos, regras legais, fórmulas ou resultados do motor em uma tarefa exclusivamente visual.
- Mantenha a marca e o nome do produto configurados no repositório; não renomeie PlanilhaGov/RepactuaGov como parte de uma mudança apenas visual sem pedido explícito.

## Layout responsivo e acessibilidade

- Em desktop, use conteúdo com respiro, hierarquia de títulos e formulário/resumo em colunas quando couber.
- Em tablet, reduza espaçamentos e evite campos ou números comprimidos; tabelas podem rolar horizontalmente quando necessário.
- Em celular, organize formulários em uma coluna, preserve a ordem do fluxo e permita consultar o resumo sem ocupar toda a tela. Botões e campos precisam de alvos de toque confortáveis.
- Garanta contraste WCAG 2.1 AA para texto e componentes, foco de teclado visível, navegação por teclado e associação programática entre rótulo, ajuda, erro e campo.
- Respeite `prefers-reduced-motion`; animação deve ser breve e nunca necessária para entender uma mudança.

## Como implementar mudanças visuais

1. Leia `README.md`, `STATUS.md`, `prd.md` e os arquivos da tela que será alterada; verifique o estado do Git e preserve mudanças existentes.
2. Confirme o objetivo da etapa no produto antes de reorganizar fluxos. PRD, regras do motor e decisões do domínio têm precedência sobre exemplos visuais.
3. Centralize cores, tipografia, raios, sombras e medidas em tokens CSS semânticos; reutilize componentes e estilos existentes.
4. Faça a mudança de ponta a ponta na interface afetada, sem reescrever o motor de cálculo nem alterar parâmetros legais em uma tarefa de identidade visual.
5. Revise os modos responsivos, teclado, foco, contraste e estados completos. Mantenha a interface coerente com os limites reais da demo.
6. Rode as verificações existentes apropriadas (`npm run typecheck`, `npm test` e `npm run build`) e relate o resultado. Não marque funcionalidades incompletas como prontas.
7. Atualize `STATUS.md` ou documentação apenas quando a implementação realmente mudar o estado descrito. Não faça commit ou push sem pedido explícito.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
