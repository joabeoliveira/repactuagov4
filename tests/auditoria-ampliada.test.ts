import assert from "node:assert/strict";
import test from "node:test";
import { auditInput } from "../src/engine/index";
import type { CalculationInput } from "../src/engine/types";
import { createDemoInput } from "../src/app/demo-input";

function cloneInput(): CalculationInput {
  return JSON.parse(JSON.stringify(createDemoInput())) as CalculationInput;
}

function codesOf(input: CalculationInput): string[] {
  return auditInput(input).map((warning) => warning.code);
}

test("auditoria ampliada: parâmetro sem unidade (agrupado), sem fundamento/fonte e com vigência invertida", () => {
  const input = cloneInput();
  const base = input.parameters[0]!;
  input.parameters = [
    { ...base, id: "p1", code: "ISS", unit: undefined, legalReference: "", source: "", effectiveFrom: "2026-01-01", effectiveTo: "2025-06-30" },
    { ...base, id: "p2", code: "PIS", unit: undefined, legalReference: "LC 214/2025", source: "Receita Federal", effectiveFrom: "2026-01-01" },
  ];
  const warnings = auditInput(input);
  const codes = warnings.map((warning) => warning.code);
  for (const code of ["AUDIT_PARAMETER_UNIT_MISSING", "AUDIT_PARAMETER_LEGAL_REFERENCE_MISSING", "AUDIT_PARAMETER_SOURCE_MISSING", "AUDIT_PARAMETER_VIGENCY_INVERTED"]) {
    assert.ok(codes.includes(code), `esperava ${code}`);
  }
  const unit = warnings.filter((warning) => warning.code === "AUDIT_PARAMETER_UNIT_MISSING");
  assert.equal(unit.length, 1, "os parâmetros sem unidade devem vir agrupados num único alerta");
  assert.equal(unit[0]!.severity, "INFO");
  assert.match(unit[0]!.message, /2 parâmetro\(s\)/);
});

test("auditoria ampliada: insumos sem fonte, com valor zerado e datas inválidas", () => {
  const input = cloneInput();
  const post = input.posts[0]!;
  post.inputs = [
    { id: "i1", code: "COPO", label: "Copo descartável", quantity: "0", unitValue: "0.50" },
    { id: "i2", code: "SABAO", label: "Sabão em pó", quantity: "2", unitValue: "0", priceSource: "Cotação própria", sourceDate: "31/12/2025", researchedAt: "2026-13-40" },
    { id: "i3", code: "PANO", label: "Pano de chão", quantity: "2", unitValue: "8.00", priceSource: "Cotação própria", sourceDate: "2026-02-01", researchedAt: "2026-02-02" },
  ];
  const codes = codesOf(input);
  assert.ok(codes.includes("AUDIT_INPUT_QUANTITY_ZERO"));
  assert.ok(codes.includes("AUDIT_INPUT_ZERO_VALUE"));
  assert.ok(codes.includes("INSUMO_WITHOUT_PRICE_SOURCE"));
  assert.ok(codes.includes("AUDIT_INPUT_SOURCE_DATE_INVALID"));
  assert.ok(codes.includes("AUDIT_INPUT_RESEARCH_DATE_INVALID"));
  assert.ok(codes.includes("AUDIT_INPUT_SOURCE_DATE_AFTER_REFERENCE"));
});

test("auditoria ampliada: benefícios, CCT e dias úteis do contrato", () => {
  const input = cloneInput();
  input.contract.workingDaysPerMonth = "99";
  const post = input.posts[0]!;
  post.cctId = undefined;
  post.benefits = {
    transportFare: "5.00", transportTripsPerDay: "40", foodAllowance: "300", employeeCoparticipation: "0",
    other: [{ code: "SEGURO", label: "Seguro de vida", value: "0" }],
  };
  const warnings = auditInput(input);
  const codes = warnings.map((warning) => warning.code);
  for (const code of ["AUDIT_CCT_REFERENCE_MISSING", "AUDIT_BENEFIT_TRANSPORT_TRIPS_INCOHERENT", "AUDIT_BENEFIT_TRANSPORT_ROUTE_MISSING", "AUDIT_BENEFIT_AGREEMENT_REFERENCE_MISSING", "AUDIT_BENEFIT_WITHOUT_VALUE", "AUDIT_CONTRACT_WORKING_DAYS_INCOHERENT"]) {
    assert.ok(codes.includes(code), `esperava ${code}`);
  }
  assert.equal(warnings.find((warning) => warning.code === "AUDIT_BENEFIT_TRANSPORT_ROUTE_MISSING")!.severity, "INFO");
});

test("auditoria ampliada: cenário preenchido não gera alertas AUDIT_*", () => {
  const input = cloneInput();
  input.parameters = input.parameters.map((parameter) => ({
    ...parameter, unit: "razão", legalReference: "Norma aplicável", source: "Fonte oficial", effectiveFrom: "2020-01-01",
  }));
  for (const post of input.posts) {
    post.cctId = "cct-2026";
    post.benefits = { ...post.benefits, transportRoute: "Centro — obra", agreementReference: "CCT 2026" };
  }
  const auditCodes = codesOf(input).filter((code) => code.startsWith("AUDIT_"));
  assert.deepEqual(auditCodes, []);
});

test("auditoria ampliada: entrada malformada não lança", () => {
  const input = cloneInput();
  const malformed = { ...input, posts: [null, {}, { id: "x" }], parameters: [null, {}], globalInputs: [null] } as unknown as CalculationInput;
  assert.doesNotThrow(() => auditInput(malformed));
});
