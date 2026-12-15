import assert from "node:assert/strict";
import test from "node:test";
import { buildTemplateInput, PCFP_TEMPLATES } from "../src/app/template-catalog";

test("disponibiliza estruturas DEMO sem inventar salário, preço ou fonte", () => {
  const available = PCFP_TEMPLATES.filter((template) => template.status === "DISPONIVEL");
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

test("mantém o modelo de manutenção predial fora do carregamento automático (regime Sem DEMO tem planilha própria por itens)", () => {
  const maintenance = PCFP_TEMPLATES.find((template) => template.id === "manutencao-predial");
  assert.equal(maintenance?.status, "EM_DESENVOLVIMENTO");
  assert.throws(() => buildTemplateInput("manutencao-predial"), /ainda não está disponível/);
  assert.throws(() => buildTemplateInput("modelo-inexistente"), /ainda não está disponível/);
});
