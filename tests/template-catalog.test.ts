import assert from "node:assert/strict";
import test from "node:test";
import { calculate, calculateServicePlan } from "../dist/src/engine/index.js";
import { createDemoInput } from "../src/app/demo-input";
import { buildServiceTemplate, buildTemplateInput, PCFP_TEMPLATES } from "../src/app/template-catalog";

test("disponibiliza modelos DEMO prontos para calcular com estimativas identificadas e sem fonte inventada", () => {
  const available = PCFP_TEMPLATES.filter((template) => template.status === "DISPONIVEL" && template.regime === "DEMO");
  assert.ok(available.length >= 9, `esperava ao menos 9 modelos DEMO, obteve ${available.length}`);

  for (const template of available) {
    assert.ok(template.referenceNote.trim().length > 0, `${template.id} deve informar referenceNote`);
    assert.match(template.referenceNote, /estimad|demonstra/i);

    const input = buildTemplateInput(template.id);
    assert.equal(input.regime, "DEMO");
    assert.equal(input.posts.length, template.roles.length);

    for (const post of input.posts) {
      assert.ok(Number(post.salaryBase) > 0, `${template.id}/${post.code} deve ter salaryBase > 0`);
      assert.ok(Number(post.quantity) >= 1, `${template.id}/${post.code} deve ter quantity >= 1`);
      assert.ok(Number(post.benefits.foodAllowance) > 0, `${template.id}/${post.code} deve ter VA > 0`);
      assert.ok(Number(post.benefits.transportFare) > 0, `${template.id}/${post.code} deve ter tarifa VT > 0`);
      for (const item of post.inputs ?? []) {
        assert.ok(Number(item.quantity) > 0, `${template.id}/${post.code}/${item.code} deve ter quantity > 0`);
        assert.ok(Number(item.unitValue) > 0, `${template.id}/${post.code}/${item.code} deve ter unitValue > 0`);
        assert.equal(item.residualValue, "0");
        assert.equal(item.priceSource, "");
        assert.equal(item.sourceDate, undefined);
        assert.equal(item.researchedAt, undefined);
        assert.match(item.allocationReason ?? "", /pesquisa de preços/i);
      }
    }

    const result = calculate(input);
    assert.notEqual(result.status, "INVALID", `${template.id} não pode gerar cálculo INVALID`);
    assert.ok(Number(result.contracts[0]?.totalMonthly ?? 0) > 0, `${template.id} deve ter totalMonthly > 0`);
  }
});

test("configura adicionais com fundamento legal objetivo nos modelos aplicáveis", () => {
  const vigDesarmada = buildTemplateInput("vigilancia-desarmada");
  assert.equal(vigDesarmada.posts[0]?.allowances.dangerRate, "0.30");
  assert.equal(vigDesarmada.posts[0]?.allowances.nightRate, "0");
  assert.equal(vigDesarmada.posts[1]?.allowances.dangerRate, "0.30");
  assert.equal(vigDesarmada.posts[1]?.allowances.nightRate, "0.20");

  const brigadista = buildTemplateInput("brigadista");
  assert.ok(brigadista.posts.every((post) => post.allowances.dangerRate === "0.30"));
  assert.equal(brigadista.posts[1]?.allowances.nightRate, "0.20");

  const portaria = buildTemplateInput("portaria-controle-acesso");
  assert.equal(portaria.posts[0]?.allowances.nightRate, "0");
  assert.equal(portaria.posts[1]?.allowances.nightRate, "0.20");

  const limpeza = buildTemplateInput("limpeza-conservacao");
  assert.equal(limpeza.posts[0]?.allowances.insalubrityRate, "0.20");
});

test("modelo de manutenção predial abre na planilha Sem DEMO com custos diretos estimados e calculáveis", () => {
  const maintenance = PCFP_TEMPLATES.find((template) => template.id === "manutencao-predial");
  assert.equal(maintenance?.status, "DISPONIVEL");
  assert.equal(maintenance?.regime, "SEM_DEMO");
  assert.ok(maintenance?.referenceNote.trim().length);
  assert.throws(() => buildTemplateInput("manutencao-predial"), /planilha Sem DEMO/);

  const items = buildServiceTemplate("manutencao-predial");
  assert.equal(items.length, 3);
  assert.ok(items.every((item) => item.unit === "HORA_TECNICA" && Number(item.monthlyQuantity) > 0 && Number(item.directUnitCost) > 0));

  const base = createDemoInput();
  const plan = calculateServicePlan({
    calculationId: "modelo-manutencao-predial",
    referenceDate: base.referenceDate,
    taxProfile: base.taxProfile,
    contract: base.contract,
    parameters: base.parameters,
    items,
  });
  assert.notEqual(plan.status, "INVALID");
  assert.ok(Number(plan.totalMonthly) > 0);

  assert.throws(() => buildServiceTemplate("limpeza-conservacao"), /ainda não está disponível/);
  assert.throws(() => buildTemplateInput("modelo-inexistente"), /ainda não está disponível/);
});
