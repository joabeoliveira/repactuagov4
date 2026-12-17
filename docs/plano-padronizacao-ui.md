# Plano de Padronização Visual e Estrutural da Interface (UI)

**Projeto:** PlanilhaGov / RepactuaGov (`e:\apps\repactuagov4`)  
**Tela de referência (Padrão Ouro):** **PCFP · Licitação** (`src/app/page.tsx` + `src/app/globals.css`)  
**Objetivo:** Eliminar distorções de alinhamento, espaçamento, recuos, bordas duplicadas ("card dentro de card"), tipografia, cores e estrutura de seções entre todas as telas do sistema, garantindo que **Painel**, **Montar com IA**, **Modo Planilha (Excel)**, **Dispensa/SRP**, **Sem DEMO**, **Visão Analítica**, **Recomposição (Repactuação, Reajuste, Reequilíbrio)** e **Apoio Contratual** sigam exatamente a mesma linguagem visual e ritmo da tela **Licitação**.

---

## 1. Regras e Restrições Obrigatórias (Para a LLM Executora)

1. **Ler `AGENTS.md` antes de qualquer edição.** Todos os tokens de cor, tipografia, raios e sombras são definidos ali e em `:root` de `src/app/globals.css`.
2. **Proibido alterar regras de cálculo, fórmulas, parâmetros legais ou o motor em `src/engine/`.** Esta é uma tarefa exclusivamente visual/estrutural de UI.
3. **Proibido criar cores hexadecimais ou `rgb(...)` avulsas.** Use exclusivamente os tokens de `:root` em `src/app/globals.css`.
4. **Preservar acessibilidade (WCAG 2.1 AA), foco visível, navegação por teclado e testes existentes.**
5. **Não usar `npm run build` sem rodar `typecheck` e `test` antes.** Ao final, validar `npm.cmd run typecheck`, `npm.cmd test` e `npm.cmd run build`.

---

## 2. Anatomia do Padrão Ouro (Tela "Licitação")

Toda tela principal do aplicativo deve reproduzir exatamente a seguinte hierarquia de layout, espaçamentos e componentes visuais definida em `src/app/page.tsx` e `src/app/globals.css`:

```
<main className="app-shell">                     <!-- width: 100%; max-width: 1600px; margin: 0 auto; padding: 0 32px 24px -->
  <section className="intro">                    <!-- padding: 32px 0 24px (var(--space-6) 0 var(--space-5)) -->
    <p className="eyebrow">CATEGORIA</p>         <!-- 12px / 600 / uppercase / letter-spacing 0.04em / var(--blue) -->
    <h1>Título da tela</h1>                      <!-- 26px / 600 / letter-spacing -0.035em / var(--navy) -->
    <p>Descrição objetiva em até 720px.</p>      <!-- 14px / var(--muted) / margin-top: 10px -->
  </section>

  <div className="notice" role="note">           <!-- margin-bottom: 24px; padding: 14px 16px; border: 1px solid var(--amber); bg: var(--amber-bg); radius: 10px -->
    <span className="notice-icon" aria-hidden="true">i</span>
    <p><strong>Aviso.</strong> Texto orientativo...</p>
  </div>

  <section className="panel">                    <!-- padding: 24px; border: 1px solid var(--line); border-radius: 16px; bg: var(--surface); shadow-card -->
    <div className="panel-heading">              <!-- flex justify-between; margin-bottom: 20px -->
      <div>
        <p className="eyebrow">SUBTÍTULO</p>
        <h2>Título da seção</h2>                 <!-- 15px / 600 / var(--navy) -->
      </div>
      <span className="draft-tag">Tag</span>     <!-- pílula âmbar padrão -->
    </div>

    <fieldset className="form-section">          <!-- border: 0; border-top: 1px solid var(--line); padding: 18px 0; margin: 0 -->
      <legend>Subseção</legend>                  <!-- 15px / 600 / var(--navy) -->
      <div className="form-grid">                <!-- 2 colunas com gap: 15px 16px -->
        <div className="field">                  <!-- label 13px/500; input/select height: 42px; radius: 10px; padding: 8px 10px -->
          ...
        </div>
      </div>
    </fieldset>

    <div className="panel-actions">              <!-- flex justify-between; padding-top: 18px -->
      ...
    </div>
  </section>
</main>
```

---

## 3. Diagnóstico Completo das Distorções Encontradas

| # | Arquivo / Tela | Problema Encontrado | Impacto Visual |
|---|---|---|---|
| **1** | `src/app/globals.css` | 4 variáveis usadas no CSS **não existem em `:root`**: `--surface-subtle`, `--surface-secondary`, `--border-subtle`, `--text-secondary`. | O alternador `Assistente \| Planilha` perde o fundo `#F8F9FB` e o hover `#F1F3F7`; bordas/textos ficam transparentes ou sem fallback. |
| **2** | `src/app/dashboard-panel.tsx` + `.css` | Não usa `<main className="app-shell">`, usa `<div className="dash-panel">` com `max-width: 1200px` sem padding lateral/vertical nem `margin: 0 auto`. | Conteúdo **cola na borda esquerda e no topo** do workspace; largura máxima diferente (`1200px` vs `1600px`); cabeçalho, notice e botões duplicam classes com tamanhos/pesos diferentes (`.dash-btn` vs `.button`). |
| **3** | `src/app/page.tsx` + `ai-plan-builder.tsx` + `.css` | Na área `ai-builder`, `page.tsx` renderiza `<AIPlanBuilder />` direto em `<main className="app-shell">` **sem `.intro` e sem `.notice`**. | O card branco cola no topo (`0px` de recuo superior) e não possui `<h1>` da página; botões internos usam `14px/500` em vez de `13px/600` (`.button`); badge usa estilo próprio azul em vez de `.draft-tag`. |
| **4** | `src/app/procurement-panel.tsx` + `.css` | Renderizado dentro do Passo 1 (`.panel`), mas usa `<fieldset className="procurement-fieldset">` com **borda fechada, `border-radius: 16px`, `box-shadow` e `padding: 16px`**. | Efeito **"card dentro de card"** com recuo duplo em relação aos blocos vizinhos (`Dados do contrato` e `Regime e perfil tributário`, que usam `.form-section` com apenas `border-top`). |
| **5** | `src/app/spreadsheet-view.tsx` + `.css` + `page.tsx` | Usa `.sp-shell` com `.sp-eyebrow` (`11px`), `<h2>` (`20px`), `.sp-badge-demo` e `.sp-btn` próprios. No `page.tsx`, a barra de ações abaixo da grade fica solta fora de um `.panel`. | Quebra a hierarquia tipográfica (título de seção `20px` vs `15px` da Licitação) e cria botões/avisos com bordas e alturas diferentes. |
| **6** | `src/app/globals.css` + `service-plan-planner.tsx` | `.contract-tools-page` só define `max-width: 1600px` (sem `display: grid; gap: 18px;` ou margem entre `.panel`). | Em **Sem DEMO** (`service-plan-planner.tsx`), os 4 `<section className="panel contract-tool-panel">` ficam **colados verticalmente com `0px` de espaço** entre um card e o próximo. |
| **7** | `src/app/contract-tools.tsx` + `.css` | Mistura `.panel` / `.button` globais com blocos internos customizados (`.recomp-quickbar` com `border-radius: 16px` e `.recomp-quick-item` com outra borda interna; inputs com `40px` vs `42px`). | Excesso de bordas aninhadas dentro do mesmo painel e leve desalinhamento de altura nos campos. |
| **8** | `src/app/analytics-panel.tsx` | Usa `.app-shell` + `.intro` + `.panel`, mas não exibe o `.notice` demonstrativo nem espaçamento inferior consistente; `.analytics-page` não tem gap definido. | Transição visual seca se houver mais de um bloco e falta de alinhamento de aviso com as demais telas. |
| **9** | Global (todas as áreas) | Somente a área `pcfp` (Licitação) renderiza `<footer className="page-footer">`. | Demais telas terminam de forma abrupta sem rodapé institucional. |

---

## 4. Plano de Implementação Detalhado (Passo a Passo)

### Etapa 1 — Corrigir Tokens e Classes Base em `src/app/globals.css`

#### [MODIFY] `src/app/globals.css`
1. **Adicionar aliases semânticos faltantes em `:root`** (após `--font-mono`, por volta da linha 36) para eliminar qualquer variável indefinida:
   ```css
   --surface-subtle: var(--blue-soft);
   --surface-secondary: var(--blue-pale);
   --border-subtle: var(--line-subtle);
   --text-secondary: var(--muted);
   ```
2. **Garantir espaçamento vertical consistente entre múltiplos `.panel` em páginas de ferramentas e analítica** (por volta das linhas 1646–1668):
   - Em `.contract-tools-page`:
     ```css
     .contract-tools-page {
       max-width: 1600px;
       display: flex;
       flex-direction: column;
     }
     .contract-tools-page > .panel + .panel {
       margin-top: 18px;
     }
     ```
     *(Usar `flex-direction: column` + `.panel + .panel { margin-top: 18px; }` preserva o `padding` de `.intro` e o `margin-bottom: 24px` de `.notice` exatamente iguais à tela Licitação, sem somar gaps indesejados.)*
   - Aplicar a mesma regra para `.analytics-page`:
     ```css
     .analytics-page {
       display: flex;
       flex-direction: column;
     }
     .analytics-page > .panel + .panel {
       margin-top: 18px;
     }
     ```
3. **Padronizar espaçamento de `.view-mode-switcher` e `.spreadsheet-mode-section` no `page.tsx`**:
   - Garantir que `.spreadsheet-mode-section` não crie recuo diferente do `.workspace`:
     ```css
     .spreadsheet-mode-section {
       display: grid;
       gap: 18px;
     }
     .spreadsheet-actions-panel {
       display: flex;
       flex-wrap: wrap;
       align-items: center;
       justify-content: space-between;
       gap: 12px;
       padding: 16px 24px;
     }
     ```

---

### Etapa 2 — Padronizar o Painel Inicial (`src/app/dashboard-panel.tsx` e `src/app/dashboard-panel.css`)

#### [MODIFY] `src/app/dashboard-panel.tsx`
Substituir o wrapper raiz e os blocos customizados pelas classes padrão da tela Licitação:
1. Envolver o componente em `<main className="app-shell dashboard-page">` (em vez de `<div className="dash-panel">`).
2. Substituir `<header className="dash-header">` por:
   ```tsx
   <section className="intro">
     <p className="eyebrow">VISÃO GERAL · PLANILHAGOV</p>
     <h1>Monte a planilha de custos em minutos</h1>
     <p>
       Comece descrevendo a contratação com IA, abra um modelo pronto já calculável ou monte sua planilha do zero.
     </p>
   </section>
   ```
3. Substituir `<div className="dash-notice" role="note">` pelo `.notice` padrão:
   ```tsx
   <div className="notice" role="note">
     <span className="notice-icon" aria-hidden="true">i</span>
     <p>
       <strong>Ambiente demonstrativo.</strong> Os modelos apresentam valores de referência estimados para 2026 e não
       homologados. Substitua salários pelo piso da CCT aplicável e confirme preços em pesquisa de mercado. Os dados
       ficam apenas nesta sessão.
     </p>
   </div>
   ```
4. Substituir todos os botões `.dash-btn`, `.dash-btn-primary`, `.dash-btn-secondary` pelas classes globais `.button`, `.button-primary`, `.button-secondary`.
5. No card de rascunho atual (`.dash-draft-card`), manter o mesmo acabamento de `.panel` (`padding: 20px 24px; border: 1px solid var(--blue); border-radius: var(--radius-card); margin-bottom: 24px;`), garantindo que os títulos de seção sigam `15px / 600 / var(--navy)` (como `.panel-heading h2`).
6. Envolver as seções ("Caminhos para começar", "Modelos prontos para calcular", "Atalhos para recomposição e regimes") em `<div className="dash-sections">` com `display: grid; gap: 24px;` para manter ritmo vertical idêntico ao espaçamento entre `.stepper`, `.panel` e `.next-steps-panel`.

#### [MODIFY] `src/app/dashboard-panel.css`
- Remover `.dash-panel`, `.dash-header`, `.dash-eyebrow`, `.dash-lead`, `.dash-notice`, `.dash-notice-badge`, `.dash-btn`, `.dash-btn-primary`, `.dash-btn-secondary` (que agora vêm do `globals.css`).
- Remover `max-width: 1200px` para respeitar `max-width: 1600px` de `.app-shell` e alinhar as margens laterais com todas as demais páginas.
- Manter apenas os estilos específicos dos grids e cards (`.dash-sections`, `.dash-draft-card`, `.dash-paths-grid`, `.dash-path-card`, `.dash-templates-grid`, `.dash-template-card`, `.dash-shortcuts-grid`, `.dash-shortcut-btn`), garantindo `padding: 24px` (`.dash-path-card`, `.dash-template-card`) e `border-radius: var(--radius-card)` (`16px`).

---

### Etapa 3 — Padronizar "Montar PCFP com IA" (`src/app/page.tsx`, `src/app/ai-plan-builder.tsx`, `src/app/ai-plan-builder.css`)

#### [MODIFY] `src/app/page.tsx`
Na renderização de `activeArea === "ai-builder"` (atualmente só `<main className="app-shell"><AIPlanBuilder ... /></main>`):
- Adicionar o bloco `.intro` e o bloco `.notice` idênticos aos da tela Licitação antes de `<AIPlanBuilder />`:
  ```tsx
  <main className="app-shell">
    <section className="intro">
      <p className="eyebrow">PLANEJAMENTO COM INTELIGÊNCIA ARTIFICIAL</p>
      <h1>Montar planilha de custos com IA</h1>
      <p>
        Descreva a contratação em linguagem natural para gerar uma estrutura inicial de postos, jornadas, benefícios e insumos.
      </p>
    </section>

    <div className="notice" role="note">
      <span className="notice-icon" aria-hidden="true">i</span>
      <p>
        <strong>Estimativa orientativa por IA.</strong> Os salários, adicionais e preços propostos são referências iniciais
        não homologadas. Confira a CCT vigente e realize pesquisa de preços antes de utilizar os valores.
      </p>
    </div>

    <AIPlanBuilder ... />
  </main>
  ```

#### [MODIFY] `src/app/ai-plan-builder.tsx` + `src/app/ai-plan-builder.css`
1. Fazer o container principal usar `<section className="panel ai-plan-builder" ...>` (herdando `padding: 24px`, borda, raio `16px` e sombra de `.panel`).
2. Usar `.panel-heading` no cabeçalho interno do card:
   ```tsx
   <div className="panel-heading">
     <div>
       <p className="eyebrow">DESCRIÇÃO DA CONTRATAÇÃO</p>
       <h2>Gerar estrutura inicial de postos e insumos</h2>
     </div>
     <span className="draft-tag">Estimativa · não homologada</span>
   </div>
   ```
3. Substituir `.ai-plan-builder-btn-primary` e `.ai-plan-builder-btn-secondary` pelas classes globais `.button button-primary` e `.button button-secondary`.
4. Substituir `.ai-plan-builder-input` / `.ai-plan-builder-field` pelos padrões `.field` (`height: 42px`, `font-size: 13px`, `padding: 8px 10px`, `label` em `13px / 500`).
5. Padronizar `.ai-plan-builder-hint` para usar `.field-hint` (`12px`, `var(--muted)`).
6. Alinhar `.ai-plan-builder-apply-bar` ao layout de `.panel-actions` (`border-top: 1px solid var(--line); padding-top: 18px;`).

---

### Etapa 4 — Eliminar "Card dentro de Card" no `ProcurementPanel` (`src/app/procurement-panel.tsx` e `src/app/procurement-panel.css`)

#### [MODIFY] `src/app/procurement-panel.tsx`
Na tela **Licitação** (`page.tsx`), o Passo 1 é um único `<section className="panel">` dividido internamente por `<fieldset className="form-section">` (borda apenas no topo: `border: 0; border-top: 1px solid var(--line); padding: 18px 0;`).
Atualmente, `ProcurementPanel` quebra esse padrão ao usar `procurement-fieldset` (uma caixa fechada com borda, `border-radius: 16px` e sombra).
1. Trocar `<fieldset className="procurement-fieldset">` por `<fieldset className="form-section procurement-section">`.
2. Trocar os cards de seleção de modalidade (`.procurement-mode-card`) para seguir exatamente a geometria de `.choice-card` em `globals.css`:
   - `padding: 12px`, `border-radius: var(--radius-control)`, `border: 1px solid var(--line)` (e `.selected` / `.is-selected` com `border-color: var(--blue); background: var(--blue-soft);`), `strong` em `12px` / `var(--navy)` e `small` em `12px` / `var(--muted)`.
3. Trocar `.procurement-fields-row` por `.form-grid` e `.procurement-field` por `.field` (garantindo `height: 42px` e `font-size: 13px` idênticos aos demais campos do Passo 1).

#### [MODIFY] `src/app/procurement-panel.css`
- Remover estilos duplicados de `.procurement-fieldset` (borda fechada, `border-radius: var(--radius-card)`, `box-shadow`, `padding`) e `.procurement-field` (inputs customizados).
- Manter `.procurement-section` com apenas `display: grid; gap: var(--space-3);` sobre os estilos herdados de `.form-section`.
- Ajustar `.procurement-mode-grid` para empilhar em 1 coluna abaixo de `680px` (`grid-template-columns: 1fr`), evitando aperto de texto em tablets e celulares.
- Garantir alinhamento do `ProcurementSummary` dentro da `.summary-card` (`margin-top: 12px; padding: 12px; border-radius: var(--radius-control);` sem quebrar o ritmo de `.amount-block`).

---

### Etapa 5 — Padronizar o "Modo Planilha (estilo Excel)" (`src/app/spreadsheet-view.tsx`, `src/app/spreadsheet-view.css`, `src/app/page.tsx`)

#### [MODIFY] `src/app/spreadsheet-view.tsx` e `src/app/spreadsheet-view.css`
1. Fazer o container principal usar `<section className="panel sp-shell">` (herdando padding, borda, raio e sombra padrão de `.panel`).
2. Padronizar o cabeçalho do modo planilha com `.panel-heading`:
   ```tsx
   <div className="panel-heading">
     <div>
       <p className="eyebrow">MODO PLANILHA · ANEXO VII-D (IN SEGES Nº 5/2017)</p>
       <h2>Grade editável de custos e formação de preços</h2>
     </div>
     <div className="sp-toolbar-actions">
       <span className="draft-tag">DEMO · não homologado</span>
       <button type="button" className="button button-primary" onClick={handleAddPost}>
         <span aria-hidden="true">＋</span> Adicionar posto
       </button>
     </div>
   </div>
   ```
   *(Isso corrige o `<h2>` de `20px` para `15px`, o eyebrow de `11px` para `12px`, o badge `.sp-badge-demo` para `.draft-tag` e o botão `.sp-btn-primary` para `.button button-primary`.)*
3. No `src/app/page.tsx`, envolver a barra inferior do modo planilha em `<div className="panel spreadsheet-actions-panel">` para não deixar botões soltos diretamente sobre o fundo `--canvas`.
4. Na tabela da grade (`.sp-grid`), preservar os tokens de superfície (`var(--surface)`, `var(--blue-soft)`, `var(--blue-pale)`, `var(--info-bg)`), garantindo `font-variant-numeric: tabular-nums` e `--font-mono` em todas as células numéricas.

---

### Etapa 6 — Padronizar Recomposição (`contract-tools.tsx` + `contract-tools.css`), Sem DEMO (`service-plan-planner.tsx`) e Visão Analítica (`analytics-panel.tsx`)

#### [MODIFY] `src/app/contract-tools.tsx` + `src/app/contract-tools.css`
1. **Uniformizar altura de inputs dentro da tabela e barra rápida:** alterar `.recomp-quick-controls .currency-input` e `.recomp-cell-editor input[type="number"]` para `height: 42px` (ou `38px` somente dentro de célula compacta da tabela, documentado; `42px` nos filtros do topo) para alinhar com `.field input`.
2. **Reduzir "caixas dentro de caixas" na `.recomp-quickbar`:** manter `.recomp-quickbar` com fundo `var(--blue-soft)` e borda `1px solid var(--line)` e raio `var(--radius-control)` (`10px` em vez de `16px`), e remover a borda/fundo de card individual em `.recomp-quick-item` (usando um grid limpo com `.field` padrão), deixando o visual idêntico ao bloco de filtros/parâmetros da tela Licitação.
3. **Alinhar `.recomp-action-bar` a `.panel-actions`:** usar `border-top: 1px solid var(--line); padding-top: 18px; margin-top: 4px;` para separar claramente o conteúdo das ações finais (**Limpar simulação**, **Baixar Excel**, **Baixar PDF**, **Aplicar à planilha base**).

#### [MODIFY] `src/app/service-plan-planner.tsx`
- Verificar que todos os `<section className="panel contract-tool-panel">` tenham `gap: 18px` entre si via regra da Etapa 1 (`.contract-tools-page > .panel + .panel { margin-top: 18px; }`).
- Garantir que o bloco de resultado use a mesma tipografia de `.tool-result-grid` e botões `.button button-primary` / `.button-secondary`.

#### [MODIFY] `src/app/analytics-panel.tsx`
- Adicionar o banner `<div className="notice" role="note">` padrão logo após `<section className="intro">` (antes do `<section className="panel analytics-panel">`), mantendo consistência com Licitação, Sem DEMO e Recomposição.

---

### Etapa 7 — Rodapé Institucional Consistente em Todas as Áreas (`src/app/access-shell.tsx` ou `src/app/page.tsx`)

#### [MODIFY] `src/app/page.tsx` (ou mover para `src/app/access-shell.tsx`)
- Hoje, `<footer className="page-footer">` existe apenas dentro do `else` final de `page.tsx` (tela **Licitação**).
- Mover `<footer className="page-footer">` para fora da ramificação condicional de `page.tsx` (ou dentro de `.app-workspace` em `AccessShell`, com `padding: 0 32px 24px` / alinhado ao `max-width: 1600px` de `.app-shell`), de modo que **Painel**, **Montar com IA**, **Sem DEMO**, **Visão Analítica**, **Recomposição** e **Apoio Contratual** tenham exatamente o mesmo rodapé e respiro inferior da tela **Licitação**.

---

## 5. Checklist de Conferência por Tela (Para a LLM Validar Após Implementar)

- [ ] **Tokens CSS:** Nenhuma variável indefinida em `globals.css` ou nos CSS dos componentes; zero cores hex/rgb avulsas fora de `:root`.
- [ ] **Painel Inicial:** Alinhado à esquerda/centro igual à Licitação (`app-shell`, `max-width: 1600px`, `padding: 0 32px 24px`); `.intro` + `.notice` padrão; botões `.button`.
- [ ] **Montar com IA:** Tem `.intro` + `.notice` no topo; card usa `.panel` + `.panel-heading` + `.draft-tag` + `.button`.
- [ ] **Licitação (Passo 1 a 4):** `ProcurementPanel` usa `.form-section` (sem borda fechada dupla dentro do card) e `.choice-card` / `.field` alinhados.
- [ ] **Modo Planilha (Excel):** Cabeçalho usa `.panel-heading` + `.draft-tag` + `.button-primary`; barra inferior dentro de `.panel`.
- [ ] **Sem DEMO:** Os 4 painéis possuem `18px` de espaçamento vertical entre si (não ficam colados).
- [ ] **Repactuação / Reajuste / Reequilíbrio:** Barra rápida sem excesso de caixas aninhadas; rodapé de ações separado por linha divisória (`.panel-actions`); zero overflow horizontal em `390px`.
- [ ] **Visão Analítica:** Possui `.notice` padrão após `.intro`.
- [ ] **Rodapé:** `.page-footer` presente e alinhado em todas as rotas/áreas.

---

## 6. Plano de Verificação Obrigatória

Após aplicar as alterações, executar na raiz `e:\apps\repactuagov4`:

1. **Verificações automatizadas:**
   ```powershell
   npm.cmd run typecheck
   npm.cmd test
   npm.cmd run build
   ```
   *(Obs.: no Windows, se `npm.cmd run build` dentro de sandbox falhar com erro de junction point `os error 5` em `.next\node_modules`, executar fora do sandbox.)*

2. **Atualização de testes SSR (se necessário):**
   - `tests/dashboard-panel.test.tsx`, `tests/spreadsheet-view.test.tsx` e `tests/audit.test.tsx` verificam classes/estrutura HTML no SSR (`renderToStaticMarkup`). Caso alguma classe antiga (`dash-btn`, `sp-badge-demo`, etc.) seja afirmada em algum `assert`, atualizar o teste correspondente para a classe padronizada.

3. **Inspeção visual no navegador (Desktop `1440×900` e Mobile `390×844`):**
   - Comparar lado a lado **Painel**, **Montar com IA**, **Licitação (Assistente e Planilha)**, **Dispensa/SRP**, **Sem DEMO**, **Visão Analítica** e **Repactuação/Reajuste**.
   - Confirmar alinhamento da margem esquerda do título `<h1>`, espaçamento do `.notice`, altura de botões/inputs (`40px`/`42px`), ausência de card dentro de card no Passo 1 e ausência de scroll horizontal no mobile.
