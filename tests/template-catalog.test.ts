import assert from "node:assert/strict";
import test from "node:test";
import { buildServiceTemplate, buildTemplateInput, PCFP_TEMPLATES } from "../src/app/template-catalog";

test("disponibiliza estruturas DEMO sem inventar salário, preço ou fonte", () => {
  const available = PCFP_TEMPLATES.filter((template) => template.status === "DISPONIVEL" && template.regime === "DEMO");
  assert.equal(available.length, 6);
  for (const template of available) {
    const input = buildTemplateInput(template.id);
    assert.equal(input.regime, "DEMO");
    assert.equal(input.posts.length, template.roles.length);
    assert.ok(input.posts.every((post) => post.salaryBase === "0"));
    assert.ok(input.posts.every((post) => post.allowances.insalubrityRate === "0" && post.allowances.dangerRate === "0" && post.allowances.nightRate === "0"));
    assert.ok(input.posts.flatMap((post) => post.inputs ?? []).every((item) => item.unitValue === "0" && item.residualValue === "0" && !item.sourceDate));
  }
});

test("modelo de manutenção predial abre na planilha Sem DEMO com itens zerados", () => {
  const maintenance = PCFP_TEMPLATES.find((template) => template.id === "manutencao-predial");
  assert.equal(maintenance?.status, "DISPONIVEL");
  assert.equal(maintenance?.regime, "SEM_DEMO");
  assert.throws(() => buildTemplateInput("manutencao-predial"), /planilha Sem DEMO/);
  const items = buildServiceTemplate("manutencao-predial");
  assert.equal(items.length, 3);
  assert.ok(items.every((item) => item.directUnitCost === "0.00" && item.unit === "HORA_TECNICA"));
  assert.throws(() => buildServiceTemplate("limpeza-conservacao"), /ainda não está disponível/);
  assert.throws(() => buildTemplateInput("modelo-inexistente"), /ainda não está disponível/);
});
