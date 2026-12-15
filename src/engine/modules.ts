import { Decimal, decimalString, money, nonNegative } from "./decimal.js";
import type { DecimalValue } from "./decimal.js";
import { ParameterResolver } from "./parameters.js";
import type { AllowancesInput, BenefitsInput, InputItem, LegalParameter, ModuleResult, PostInput, RubricResult, Warning } from "./types.js";

type Ctx = { resolver: ParameterResolver; warnings: Warning[]; postId: string };

function rubric(code: string, label: string, module: string, base: Decimal, rate: Decimal | undefined, value: Decimal, formula: string, parameter?: LegalParameter): RubricResult {
  return { code, label, module, base: decimalString(base), ...(rate ? { rate: rate.toString() } : {}), value: decimalString(value), formula, legalReferences: parameter?.legalReference ? [parameter.legalReference] : [], parameterIds: parameter ? [parameter.id] : [] };
}
function module(code: string, label: string, rubrics: RubricResult[], total?: Decimal): ModuleResult {
  return { code, label, rubrics, total: decimalString(total ?? rubrics.reduce((sum, item) => sum.plus(item.value), new Decimal(0))) };
}
function param(ctx: Ctx, code: string) { return ctx.resolver.get(code); }
function d(value: DecimalValue): Decimal { return new Decimal(value); }

export function calculateModule1(post: PostInput, ctx: Ctx): ModuleResult {
  const salary = d(post.salaryBase); const a = post.allowances; const rows: RubricResult[] = [rubric("M1_SALARY_BASE", "Salário-base", "M1", salary, undefined, money(salary), "salário-base")];
  addAllowance(rows, "M1_DANGER", "Periculosidade", salary, a.dangerRate, "salário-base × periculosidade");
  const insalubrityBase = a.insalubrityBase === undefined ? salary : d(a.insalubrityBase);
  addAllowance(rows, "M1_INSALUBRITY", "Insalubridade", insalubrityBase, a.insalubrityRate,
    a.insalubrityBase === undefined ? "salário-base padrão da simulação × insalubridade" : "base configurada × insalubridade");
  addAllowance(rows, "M1_NIGHT", "Adicional noturno", a.nightBase === undefined ? new Decimal(0) : d(a.nightBase), a.nightRate, "base noturna configurada × adicional noturno");
  if (a.insalubrityBase === undefined && !d(a.insalubrityRate).isZero()) ctx.warnings.push({ code: "INSALUBRITY_BASE_DEFAULTED", severity: "INFO", message: "A simulação usou o salário-base como base da insalubridade. Confirme se a norma coletiva ou a regra aplicável ao posto prevê outra base.", entityId: post.id });
  if (a.nightBase === undefined && !d(a.nightRate).isZero()) ctx.warnings.push({ code: "NIGHT_BASE_MISSING", severity: "WARNING", message: "Base noturna não informada.", entityId: post.id });
  if (a.reducedNightHourValue) rows.push(rubric("M1_REDUCED_NIGHT_HOUR", "Hora noturna reduzida", "M1", d(a.reducedNightHourValue), undefined, d(a.reducedNightHourValue), "valor informado"));
  for (const item of a.other ?? []) rows.push(rubric(item.code, item.label, "M1", d(item.value), undefined, money(item.value), "valor informado"));
  return module("M1", "Composição da remuneração", rows);
}
function addAllowance(rows: RubricResult[], code: string, label: string, base: Decimal, rateValue: DecimalValue, formula: string) {
  const rate = d(rateValue); rows.push(rubric(code, label, "M1", base, rate, money(base.times(rate)), formula));
}

export function calculateModule21(module1: ModuleResult, ctx: Ctx): ModuleResult {
  const thirteenth = param(ctx, "DECIMO_TERCEIRO"); const vacation = param(ctx, "FERIAS_TERCO"); const base = d(module1.total);
  return module("M2.1", "13º salário e férias", [rubric("M21_THIRTEENTH", "13º salário", "M2.1", base, thirteenth.value, base.times(thirteenth.value), "M1 × parâmetro 13º", thirteenth.parameter), rubric("M21_VACATION_THIRD", "Férias + 1/3", "M2.1", base, vacation.value, base.times(vacation.value), "M1 × parâmetro férias", vacation.parameter)]);
}

export function calculateModule22(module1: ModuleResult, module21: ModuleResult, post: PostInput, ctx: Ctx): ModuleResult {
  const base = d(module1.total); const profile = ctx.resolver.taxProfile(); const codes = [["INSS", "INSS"], ["RAT", "RAT"], ["SALARIO_EDUCACAO", "Salário-educação"], ["SISTEMA_S", "Sistema S"], ["INCRA", "INCRA"], ["FGTS", "FGTS"]] as const;
  const rows = codes.map(([code, label]) => {
    const result = param(ctx, code);
    const actualBase = result.parameter?.base === "SALARY_BASE" ? d(post.salaryBase) : result.parameter?.base === "MODULE1_PLUS_21" ? base.plus(module21.total) : base;
    const exemptByProfile = profile.type === "SIMPLES_ANEXO_IV" && ["SALARIO_EDUCACAO", "SISTEMA_S", "INCRA"].includes(code);
    const cprbExemption = profile.type === "DESONERADO_CPRB" && code === "INSS";
    const rate = exemptByProfile || cprbExemption ? new Decimal(0) : code === "RAT" ? result.value.times(param(ctx, "FAP").value) : result.value;
    const formula = exemptByProfile ? "zerado pelo Simples Nacional — Anexo IV" : cprbExemption ? "zerado pela desoneração da CPRB" : code === "RAT" ? "base RAT × SAT × FAP" : "base configurada × percentual";
    return rubric(`M22_${code}`, label, "M2.2", actualBase, rate, actualBase.times(rate), formula, result.parameter);
  });
  return module("M2.2", "Encargos sociais", rows);
}

export function calculateModule23(post: PostInput, contractDays: Decimal, ctx: Ctx): ModuleResult {
  const b: BenefitsInput = post.benefits;
  const gross = money((b.transportModes?.length
    ? b.transportModes.reduce((sum, mode) => sum.plus(d(mode.fare).times(d(mode.tripsPerDay))), new Decimal(0))
    : d(b.transportFare).times(d(b.transportTripsPerDay))).times(contractDays));
  const discountRate = param(ctx, "DESCONTO_VT");
  const discount = Decimal.min(gross, money(d(post.salaryBase).times(discountRate.value)));
  const net = nonNegative(gross.minus(discount));
  if (gross.minus(discount).isNegative()) ctx.warnings.push({ code: "VT_NET_VALUE_CLAMPED_TO_ZERO", severity: "INFO", message: "O desconto de VT supera o valor bruto; líquido limitado a zero.", entityId: post.id });
  if (!discountRate.parameter) ctx.warnings.push({ code: "VT_DISCOUNT_MISSING", severity: "WARNING", message: "Parâmetro de desconto de VT ausente.", entityId: post.id });
  const coparticipation = b.employeeCoparticipationMode === "PERCENT"
    ? d(b.foodAllowance).times(d(b.employeeCoparticipationRate ?? "0"))
    : d(b.employeeCoparticipation);
  const food = nonNegative(d(b.foodAllowance).minus(coparticipation));
  const rows = [
    rubric("M23_VT_GROSS", "Vale-transporte bruto", "M2.3", gross, undefined, gross, b.transportModes?.length ? "soma(modal × tarifa × viagens/dia) × dias" : "tarifa × viagens/dia × dias"),
    rubric("M23_VT_DISCOUNT", "Desconto de VT", "M2.3", d(post.salaryBase), discountRate.value, discount, "salário-base × desconto VT", discountRate.parameter),
    rubric("M23_VT_NET", "Vale-transporte líquido", "M2.3", gross.minus(discount), undefined, net, "max(0, bruto − desconto)"),
    rubric("M23_FOOD_GROSS", "Vale-alimentação bruto", "M2.3", new Decimal(1), undefined, d(b.foodAllowance), "valor mensal informado"),
    rubric("M23_FOOD_COPART", "Coparticipação no vale-alimentação", "M2.3", d(b.employeeCoparticipationMode === "PERCENT" ? b.employeeCoparticipationRate ?? "0" : "1"), undefined, coparticipation, b.employeeCoparticipationMode === "PERCENT" ? "benefício × percentual" : "valor mensal informado"),
    rubric("M23_FOOD", "Vale-alimentação líquido", "M2.3", new Decimal(1), undefined, food, "max(0, benefício bruto − coparticipação)"),
  ];
  let total = net.plus(food);
  for (const item of b.other ?? []) {
    const value = d(item.value);
    rows.push(rubric(item.code, item.label, "M2.3", new Decimal(1), undefined, value, "valor informado"));
    total = total.plus(value);
  }
  return module("M2.3", "Benefícios", rows, total);
}

export function calculateModule3(module1: ModuleResult, module21: ModuleResult, ctx: Ctx): ModuleResult {
  const base = d(module1.total); const rows = ["AVISO_PREVIO_INDENIZADO", "AVISO_PREVIO_TRABALHADO", "MULTA_FGTS"].map((code) => { const p = param(ctx, code); const b = p.parameter?.base === "MODULE1_PLUS_21" ? base.plus(d(module21.total)) : base; return rubric(`M3_${code}`, code, "M3", b, p.value, b.times(p.value), "base configurada × percentual (remuneração + M2.1 quando aplicável)", p.parameter); });
  const terminationFineRate = rows.filter((row) => row.code === "M3_MULTA_FGTS").reduce((sum, row) => sum.plus(row.rate ?? "0"), new Decimal(0));
  if (terminationFineRate.gt("0.04")) ctx.warnings.push({ code: "FGTS_FINE_ABOVE_TECHNICAL_CAP", severity: "WARNING", message: `A multa rescisória do FGTS totaliza ${terminationFineRate.times(100).toFixed(2)}%, acima do teto técnico de 4%.`, entityId: ctx.postId });
  return module("M3", "Provisão para rescisão", rows);
}

export function calculateModule4(module1: ModuleResult, post: PostInput, ctx: Ctx): ModuleResult {
  const rows: RubricResult[] = []; const base = d(module1.total); const mapping: Array<[string, string, boolean | undefined]> = [["FERIAS_REPOSICAO", "Férias", post.replacement.vacationSubstitute], ["AUSENCIAS_LEGAIS", "Ausências legais", post.replacement.legalAbsence], ["PATERNIDADE", "Paternidade", post.replacement.paternity], ["ACIDENTE", "Acidente", post.replacement.accident], ["MATERNIDADE", "Maternidade", post.replacement.maternity]];
  for (const [code, label, enabled] of mapping) { const p = param(ctx, code); rows.push(rubric(`M4_${code}`, label, "M4", base, p.value, enabled === false ? new Decimal(0) : base.times(p.value), `${enabled === false ? "0" : "base × percentual"}`, p.parameter)); }
  const intraday = param(ctx, "INTRAJORNADA"); rows.push(rubric("M4_INTRADAY", "Intrajornada", "M4", base, intraday.value, post.replacement.intradaySubstitute ? base.times(intraday.value) : new Decimal(0), "base × percentual quando habilitado", intraday.parameter));
  return module("M4", "Reposição do profissional ausente", rows);
}

export function calculateModule5(items: InputItem[], ctx: Ctx): ModuleResult {
  const rows = items.map((item, index) => {
    const category = item.category?.toLocaleUpperCase("pt-BR");
    const quantity = d(item.quantity);
    const unitValue = d(item.unitValue);
    let cost: Decimal;
    let calculation: string;
    if (category === "MATERIAIS") {
      cost = quantity.times(unitValue);
      calculation = "quantidade mensal × preço unitário";
    } else if (category === "UNIFORMES" || category === "EPI") {
      const interval = d(item.replacementFrequencyMonths ?? item.usefulLifeMonths ?? "0");
      if (interval.lte(0)) throw new Error(`REPLACEMENT_FREQUENCY_INVALID:${item.id ?? index}`);
      cost = quantity.times(unitValue).div(interval);
      calculation = "quantidade × preço unitário ÷ intervalo de reposição";
    } else {
      // Sem categoria explícita e a categoria combinada são legadas: preservam a fórmula anterior.
      const life = d(item.usefulLifeMonths ?? "0");
      if (life.lte(0)) throw new Error(`USEFUL_LIFE_INVALID:${item.id ?? index}`);
      const residual = d(item.residualValue ?? "0");
      if ((category === "EQUIPAMENTOS" || !category) && residual.gt(unitValue)) ctx.warnings.push({ code: "RESIDUAL_VALUE_EXCEEDS_UNIT_VALUE", severity: "WARNING", message: `Valor residual excede valor unitário no item ${item.label ?? item.id ?? index}.` });
      cost = quantity.times(nonNegative(unitValue.minus(residual))).div(life);
      calculation = "quantidade × max(0, valor unitário − residual) ÷ vida útil";
    }
    if (!item.priceSource) ctx.warnings.push({ code: "INSUMO_WITHOUT_PRICE_SOURCE", severity: "WARNING", message: `Insumo ${item.label ?? item.id ?? index} sem fonte de preço.` });
    return rubric(`M5_${item.code ?? item.id ?? index}`, item.label ?? "Insumo", "M5", quantity, undefined, cost, calculation);
  });
  return module("M5", "Insumos", rows);
}

export function calculateModule6(module1to5: ModuleResult[], post: PostInput, ctx: Ctx): ModuleResult {
  const subtotal = module1to5.reduce((sum, item) => sum.plus(item.total), new Decimal(0)); const ci = param(ctx, "CUSTO_INDIRETO"); const profit = param(ctx, "LUCRO"); const ciValue = subtotal.times(ci.value); const profitValue = subtotal.plus(ciValue).times(profit.value); const before = subtotal.plus(ciValue).plus(profitValue); const inside = taxRates(ctx); const denominator = new Decimal(1).minus(inside.reduce((sum, item) => sum.plus(item.value), new Decimal(0))); if (denominator.lte(0)) throw new Error("TAXES_INSIDE_TOTAL_INVALID"); const basePrice = before.div(denominator); const outside = param(ctx, "TRIBUTOS_POR_FORA").value; const final = basePrice.times(new Decimal(1).plus(outside));
  const rows = [rubric("M6_SUBTOTAL_M1_M5", "Subtotal Módulos 1 a 5", "M6", subtotal, undefined, subtotal, "soma M1 a M5"), rubric("M6_INDIRECT_COST", "Custos indiretos", "M6", subtotal, ci.value, ciValue, "subtotal × CI", ci.parameter), rubric("M6_PROFIT", "Lucro", "M6", subtotal.plus(ciValue), profit.value, profitValue, "(subtotal + CI) × lucro", profit.parameter), rubric("M6_PRICE_BEFORE_TAX", "Preço antes dos tributos", "M6", before, undefined, basePrice, "base antes dos tributos ÷ (1 − tributos por dentro)")];
  for (const tax of inside) rows.push(rubric(`M6_TAX_IN_${tax.code}`, tax.code, "M6", basePrice, tax.value, basePrice.times(tax.value), "preço-base × tributo por dentro"));
  rows.push(rubric("M6_TAX_OUT", "Tributos por fora", "M6", basePrice, outside, basePrice.times(outside), "preço-base × tributos por fora"));
  rows.push(rubric("M6_FINAL_PRICE", "Preço final", "M6", basePrice, undefined, final, "preço-base × (1 + tributos por fora)"));
  return module("M6", "Custos indiretos, lucro e tributos", rows, final);
}

function taxRates(ctx: Ctx): Array<{ code: string; value: Decimal }> {
  const profile = ctx.resolver.taxProfile();
  const iss = ctx.resolver.get("ISS", false).value;
  const rates: Array<{ code: string; value: Decimal }> = [{ code: "ISS", value: iss }];
  if (profile.type === "SIMPLES_ANEXO_IV") {
    const das = ctx.resolver.get("DAS", false);
    const fallback = d(profile.pis).plus(d(profile.cofins));
    rates.push({ code: "DAS", value: das.parameter ? das.value : fallback });
  } else {
    const pis = "effectivePis" in profile ? d(profile.effectivePis) : "pis" in profile ? d(profile.pis) : new Decimal(0);
    const cofins = "effectiveCofins" in profile ? d(profile.effectiveCofins) : "cofins" in profile ? d(profile.cofins) : new Decimal(0);
    rates.push({ code: "PIS", value: pis }, { code: "COFINS", value: cofins });
    if (profile.type === "DESONERADO_CPRB") {
      const cprb = ctx.resolver.get("CPRB", false);
      rates.push({ code: "CPRB", value: cprb.parameter ? cprb.value : d(profile.cprb) });
    }
  }
  const inside = rates.reduce((sum, item) => sum.plus(item.value), new Decimal(0));
  if (new Decimal(1).minus(inside).lte(0)) throw new Error("TAXES_INSIDE_TOTAL_INVALID");
  return rates;
}
