import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  calculate,
  calculateReadjustment,
  calculateReequilibrium,
  calculateRepactuation,
  Decimal,
} from "../dist/src/engine/index.js";
import type {
  CalculationInput,
  ReadjustmentOptions,
  ReequilibriumOptions,
  RepactuationOptions,
} from "../src/engine/types";
import {
  applyReadjustmentToInput,
  applyReequilibriumToInput,
  applyRepactuationToInput,
} from "../src/app/recomposition-apply";

function loadSampleInput(): CalculationInput {
  const path = fileURLToPath(new URL("../fixtures/06-limpeza-44h-demonstrativo.json", import.meta.url));
  const fixture = JSON.parse(readFileSync(path, "utf8")) as { input: CalculationInput };
  const base = fixture.input;
  return {
    ...base,
    posts: [
      ...base.posts,
      {
        ...base.posts[0]!,
        id: "post-encarregado",
        code: "ENC-44H",
        role: "Encarregado",
        salaryBase: "2850.00",
        inputs: [
          {
            id: "item-post-2",
            code: "EPI-ENC",
            label: "EPI Encarregado",
            category: "MATERIAIS",
            quantity: "1",
            unitValue: "95.40",
          },
        ],
      },
    ],
    globalInputs: [
      ...base.globalInputs,
      {
        id: "item-global-1",
        code: "MAT-LIMPEZA",
        label: "Material de limpeza",
        category: "MATERIAIS",
        allocation: "GLOBAL",
        quantity: "2",
        unitValue: "120.50",
      },
    ],
  };
}

test("applyRepactuationToInput espelha exatamente revisedMonthlyTotal do motor e não muta o input original", () => {
  const input = loadSampleInput();
  const originalSnapshot = JSON.stringify(input);
  const firstPostId = input.posts[0]!.id;

  const options: RepactuationOptions = {
    retroactiveMonths: 3,
    inputIndex: "0.045",
    inputIndexByPost: { "post-encarregado": "0.06" },
    newSalaryBaseByPost: {
      [firstPostId]: "1850.25",
      "post-encarregado": "3020.00",
    },
    newBenefitsByPost: {
      [firstPostId]: {
        foodAllowance: "32.50",
        transportFare: "5.20",
      },
    },
  };

  const projection = calculateRepactuation(input, options);
  const appliedInput = applyRepactuationToInput(input, options);
  const recalculated = calculate(appliedInput);

  assert.equal(JSON.stringify(input), originalSnapshot, "não deve mutar o input original");
  assert.equal(recalculated.contracts[0]?.totalMonthly, projection.revisedMonthlyTotal);
});

test("applyReadjustmentToInput espelha exatamente readjustedMonthlyTotal (somente insumos e com mão de obra)", () => {
  const input = loadSampleInput();

  const inputsOnlyOptions: ReadjustmentOptions = {
    indexName: "IPCA",
    indexRate: "0.0485",
    applicationDate: "2027-06-01",
    applyToLabor: false,
    retroactiveMonths: 2,
  };
  const projInputsOnly = calculateReadjustment(input, inputsOnlyOptions);
  const recalcInputsOnly = calculate(applyReadjustmentToInput(input, inputsOnlyOptions));
  assert.equal(recalcInputsOnly.contracts[0]?.totalMonthly, projInputsOnly.readjustedMonthlyTotal);

  const withLaborOptions: ReadjustmentOptions = {
    ...inputsOnlyOptions,
    applyToLabor: true,
  };
  const projWithLabor = calculateReadjustment(input, withLaborOptions);
  const recalcWithLabor = calculate(applyReadjustmentToInput(input, withLaborOptions));
  assert.equal(recalcWithLabor.contracts[0]?.totalMonthly, projWithLabor.readjustedMonthlyTotal);
  assert.ok(
    new Decimal(recalcWithLabor.contracts[0]!.totalMonthly).gt(recalcInputsOnly.contracts[0]!.totalMonthly),
  );
});

test("applyReequilibriumToInput espelha exatamente revisedMonthlyTotal do motor", () => {
  const input = loadSampleInput();
  const options: ReequilibriumOptions = {
    variations: {
      labor: "0.0325",
      benefits: "0.075",
      inputs: "-0.02",
    },
    retroactiveMonths: 4,
    cause: "ALTERACAO_LEGAL",
    justification: "Revisão tributária e de benefícios documentada.",
  };

  const projection = calculateReequilibrium(input, options);
  const appliedInput = applyReequilibriumToInput(input, options);
  const recalculated = calculate(appliedInput);

  assert.equal(recalculated.contracts[0]?.totalMonthly, projection.revisedMonthlyTotal);
});

test("funções de aplicação validam índices e variações inválidas", () => {
  const input = loadSampleInput();

  assert.throws(() => applyRepactuationToInput(input, { retroactiveMonths: 0, inputIndex: "-0.01" }));
  assert.throws(() => applyReadjustmentToInput(input, { indexRate: "-0.05", applicationDate: "2027-01-01" }));
  assert.throws(() =>
    applyReequilibriumToInput(input, { variations: { labor: "-1" } }),
  );
});
