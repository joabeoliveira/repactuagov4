import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "export default {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { formatCurrency } = await import("../src/app/currency-input");
const { DashboardPanel } = await import("../src/app/dashboard-panel");
const { PCFP_TEMPLATES } = await import("../src/app/template-catalog");

function renderDashboard(overrides: Partial<Parameters<typeof DashboardPanel>[0]> = {}) {
  return renderToStaticMarkup(
    <DashboardPanel
      templates={PCFP_TEMPLATES}
      onOpenTemplate={() => {}}
      onStartBlank={() => {}}
      onStartWithAi={() => {}}
      onNavigate={() => {}}
      formatCurrency={formatCurrency}
      {...overrides}
    />,
  );
}

test("renderiza título, aviso demonstrativo, caminhos iniciais e atalhos", () => {
  const html = renderDashboard();
  assert.match(html, /Monte a planilha de custos em minutos/);
  assert.match(html, /valores de referência estimados para 2026 e não homologados/i);
  assert.match(html, /Começar com IA/);
  assert.match(html, /Usar um modelo pronto/);
  assert.match(html, /Planilha em branco/);

  for (const shortcut of [
    "Repactuação",
    "Reajuste",
    "Reequilíbrio",
    "Planilha Sem DEMO",
    "Dispensa de licitação",
    "SRP (Registro de Preços)",
  ]) {
    assert.ok(html.includes(shortcut), `atalho ausente: ${shortcut}`);
  }
  assert.doesNotMatch(html, /Rascunho atual/);
});

test("calcula e exibe estimativa mensal ao vivo para modelos DEMO e Sem DEMO", () => {
  const html = renderDashboard();
  for (const template of PCFP_TEMPLATES) {
    assert.ok(html.includes(template.title), `modelo ausente: ${template.title}`);
  }
  assert.match(html, /Com DEMO/);
  assert.match(html, /Sem DEMO/);
  assert.match(html, /Abrir modelo/);
  assert.match(html, /R\$\s+\d{1,3}(\.\d{3})*,\d{2}/);
  assert.doesNotMatch(html, /Indisponível no momento/);
});

test("exibe bloco de rascunho atual quando draftSummary é informado", () => {
  const html = renderDashboard({
    draftSummary: {
      title: "Limpeza predial · Sede",
      postCount: 6,
      monthlyTotal: "28450.75",
    },
  });
  assert.match(html, /Rascunho atual/);
  assert.match(html, /Limpeza predial · Sede/);
  assert.match(html, /6 postos/);
  assert.match(html, /R\$\s*28\.450,75/);
  assert.match(html, /Continuar editando/);
});

test("exibe estado vazio quando não há modelos disponíveis", () => {
  const html = renderDashboard({ templates: [] });
  assert.match(html, /Nenhum modelo disponível no catálogo no momento/);
  assert.match(html, /Iniciar planilha em branco/);
});
