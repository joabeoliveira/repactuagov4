import test from "node:test";
import assert from "node:assert/strict";
import { calculate } from "../src/engine/index.js";
import { createDemoInput } from "../src/app/demo-input.js";

function module1With(overrides: Partial<ReturnType<typeof createDemoInput>["posts"][number]["allowances"]>) {
  const input = createDemoInput();
  input.posts[0]!.salaryBase = "2000";
  input.posts[0]!.allowances = {
    insalubrityRate: "0",
    dangerRate: "0",
    nightRate: "0",
    ...overrides,
  };
  const result = calculate(input);
  const module1 = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M1")!;
  return { result, module1 };
}

test("usa o salário-base como fallback orientativo da insalubridade e avisa sobre a premissa", () => {
  const { result, module1 } = module1With({ insalubrityRate: "0.2" });
  const insalubrity = module1.rubrics.find((rubric) => rubric.code === "M1_INSALUBRITY")!;

  assert.equal(insalubrity.base, "2000.00");
  assert.equal(insalubrity.rate, "0.2");
  assert.equal(insalubrity.value, "400.00");
  assert.match(insalubrity.formula, /salário-base padrão da simulação/);
  assert.ok(result.warnings.some((warning) => warning.code === "INSALUBRITY_BASE_DEFAULTED"));
  assert.ok(!result.warnings.some((warning) => warning.code === "INSALUBRITY_BASE_MISSING"));
});

test("preserva uma base de insalubridade explicitamente informada", () => {
  const { result, module1 } = module1With({ insalubrityRate: "0.2", insalubrityBase: "750" });
  const insalubrity = module1.rubrics.find((rubric) => rubric.code === "M1_INSALUBRITY")!;

  assert.equal(insalubrity.base, "750.00");
  assert.equal(insalubrity.value, "150.00");
  assert.match(insalubrity.formula, /base configurada/);
  assert.ok(!result.warnings.some((warning) => warning.code === "INSALUBRITY_BASE_DEFAULTED"));
});

test("calcula periculosidade sobre salário-base com o percentual informado", () => {
  const { module1 } = module1With({ dangerRate: "0.3" });
  const danger = module1.rubrics.find((rubric) => rubric.code === "M1_DANGER")!;

  assert.equal(danger.base, "2000.00");
  assert.equal(danger.rate, "0.3");
  assert.equal(danger.value, "600.00");
});
