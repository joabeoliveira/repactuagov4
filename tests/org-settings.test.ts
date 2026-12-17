import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "export default {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const {
  DEFAULT_ORG_SETTINGS,
  loadOrgSettings,
  sanitizeOrgSettings,
  saveOrgSettings,
} = await import("../src/app/org-settings");
const { SettingsPanel } = await import("../src/app/settings-panel");

test("sanitizeOrgSettings retorna valores padrão para entradas inválidas", () => {
  for (const invalid of [null, undefined, "texto", 42, []]) {
    assert.deepEqual(sanitizeOrgSettings(invalid), DEFAULT_ORG_SETTINGS);
  }
});

test("sanitizeOrgSettings limpa espaços, normaliza ISS e valida vigência", () => {
  const result = sanitizeOrgSettings({
    organizationName: "  Universidade Federal Exemplo  ",
    uasg: "  153038  ",
    defaultMunicipality: "  Brasília/DF  ",
    defaultIssPercent: " 3,5 ",
    defaultDurationMonths: "24",
  });

  assert.deepEqual(result, {
    organizationName: "Universidade Federal Exemplo",
    uasg: "153038",
    defaultMunicipality: "Brasília/DF",
    defaultIssPercent: "3.50",
    defaultDurationMonths: 24,
  });
});

test("sanitizeOrgSettings aplica fallbacks para ISS e vigência fora da faixa permitida", () => {
  const outOfRange = sanitizeOrgSettings({
    organizationName: "Órgão Teste",
    uasg: "170010",
    defaultMunicipality: "Recife/PE",
    defaultIssPercent: "15.00",
    defaultDurationMonths: 0,
  });

  assert.equal(outOfRange.defaultIssPercent, "5.00");
  assert.equal(outOfRange.defaultDurationMonths, 12);

  const negative = sanitizeOrgSettings({
    defaultIssPercent: -2,
    defaultDurationMonths: 240,
  });

  assert.equal(negative.defaultIssPercent, "5.00");
  assert.equal(negative.defaultDurationMonths, 12);
});

test("sanitizeOrgSettings aceita ISS numérico e limita tamanho de campos textuais", () => {
  const longName = "A".repeat(200);
  const longUasg = "1".repeat(40);
  const longCity = "B".repeat(150);

  const result = sanitizeOrgSettings({
    organizationName: longName,
    uasg: longUasg,
    defaultMunicipality: longCity,
    defaultIssPercent: 2,
    defaultDurationMonths: 60,
  });

  assert.equal(result.organizationName.length, 160);
  assert.equal(result.uasg.length, 20);
  assert.equal(result.defaultMunicipality.length, 100);
  assert.equal(result.defaultIssPercent, "2.00");
  assert.equal(result.defaultDurationMonths, 60);
});

test("loadOrgSettings e saveOrgSettings são seguros em ambiente SSR sem window", () => {
  assert.deepEqual(loadOrgSettings(), DEFAULT_ORG_SETTINGS);
  assert.doesNotThrow(() =>
    saveOrgSettings({
      ...DEFAULT_ORG_SETTINGS,
      organizationName: "Órgão SSR",
    }),
  );
});

test("SettingsPanel renderiza estrutura padronizada e status do ambiente no SSR", () => {
  const html = renderToStaticMarkup(
    React.createElement(SettingsPanel, {
      settings: {
        organizationName: "Ministério Exemplo",
        uasg: "170010",
        defaultMunicipality: "Brasília/DF",
        defaultIssPercent: "5.00",
        defaultDurationMonths: 12,
      },
      onChange: () => {},
      onApplyToPlan: () => {},
    }),
  );

  assert.match(html, /class="app-shell contract-tools-page"/);
  assert.match(html, /class="intro"/);
  assert.match(html, /CONFIGURAÇÕES/);
  assert.match(html, /<h1>Configurações gerais<\/h1>/);
  assert.match(html, /class="notice" role="note"/);
  assert.match(html, /class="panel contract-tool-panel"/);
  assert.match(html, /Ministério Exemplo/);
  assert.match(html, /170010/);
  assert.match(html, /Brasília\/DF/);
  assert.match(html, /Salvar preferências/);
  assert.match(html, /Aplicar à planilha atual/);
  assert.match(html, /Restaurar padrão/);
  assert.match(html, /Status do ambiente/);
  assert.match(html, /Excel/);
  assert.match(html, /PDF/);
  assert.match(html, /PostgreSQL/);
});
