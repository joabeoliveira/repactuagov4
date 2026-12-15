import { Decimal } from "./decimal.js";
import type {
  DecimalString,
  TaxTransitionYearOptions,
  TaxTransitionYearResolution,
  TaxTransitionYearRule,
  Warning,
} from "./types.js";

/**
 * Cronograma oficial de transição CBS/IBS por ano-calendário.
 *
 * Fontes (consulta em 15/12/2026):
 * - LC nº 214/2025, texto compilado (inclui a LC nº 227/2026): arts. 343–349, 361–366, 501, 508.
 * - EC nº 132/2023 — ADCT arts. 125–130.
 * - Resolução do Senado nº 61/2026 (DOU 11/12/2026): CBS 2027 = 10,5% (art. 1º); redutor 2027 = 39,7% (art. 2º).
 * - Resolução CGIBS nº 14/2026: estimativa de IBS 18,7% (premissa metodológica, NÃO vinculante).
 *
 * Honestidade: apenas 2026 e 2027 têm alíquotas fixadas em ato publicado
 * (2026 literal; 2027 derivado da Res. Senado 61/2026). De 2028 em diante o
 * Senado ainda não fixou as alíquotas de referência — os campos ficam `null`
 * e só são resolvidos com referência informada por `getTaxTransitionYearRule`.
 */
export const TAX_TRANSITION_SCHEDULE: readonly TaxTransitionYearRule[] = [
  {
    year: 2026,
    cbsRate: "0.009",
    ibsRate: "0.001",
    ibsReferenceCoefficient: null,
    issRemainingFactor: "1",
    pisCofinsExtinto: false,
    confirmed: true,
    legalBasis: "LC 214/2025, arts. 343, 346 e 348; ADCT art. 125",
    note:
      "Alíquotas-teste compensáveis com PIS/COFINS/CPRB (art. 348, I). IBS de 0,1% apenas na parcela estadual. " +
      "Recolhimento dispensado a quem cumprir obrigações acessórias (art. 348, §1º); optante do Simples não recolhe (art. 348, III, \"c\").",
  },
  {
    year: 2027,
    cbsRate: "0.104",
    ibsRate: "0.001",
    ibsReferenceCoefficient: null,
    issRemainingFactor: "1",
    pisCofinsExtinto: true,
    confirmed: true,
    legalBasis: "LC 214/2025, arts. 344 e 347; Res. Senado 61/2026, art. 1º; ADCT arts. 126 e 127",
    note:
      "CBS = referência de 2027 (10,5%, Res. Senado 61/2026) menos 0,1 p.p. (art. 347) = 10,4%. " +
      "IBS de 0,1% (0,05% estadual + 0,05% municipal, art. 344). PIS/COFINS extintos (ADCT art. 126, II); IPI zerado, exceto ZFM. " +
      "Redutor de compras governamentais de 39,7% (Res. 61/2026, art. 2º). ADI 8071 questiona noventena da CBS em 2027.",
  },
  {
    year: 2028,
    cbsRate: null,
    ibsRate: "0.001",
    ibsReferenceCoefficient: null,
    issRemainingFactor: "1",
    pisCofinsExtinto: true,
    confirmed: false,
    legalBasis: "LC 214/2025, arts. 344, 347 e 354; ADCT art. 127",
    note:
      "CBS pendente: referência a fixar pelo Senado até 31/10/2027; cobrança = referência − 0,1 p.p. (art. 347). " +
      "IBS de 0,1% (0,05% estadual + 0,05% municipal, art. 344). PIS/COFINS extintos; ISS integral.",
  },
  {
    year: 2029,
    cbsRate: null,
    ibsRate: null,
    ibsReferenceCoefficient: "0.10",
    issRemainingFactor: "0.90",
    pisCofinsExtinto: true,
    confirmed: false,
    legalBasis: "ADCT art. 128, I; LC 214/2025, arts. 361–365, 501 e 508",
    note:
      "IBS = referência do ano × 10% (ADCT art. 130, §3º, V). ICMS e ISS a 90% das alíquotas vigentes em 31/12/2028. " +
      "CBS na referência do ano, pendente de resolução do Senado (fixação até 31/10/2028).",
  },
  {
    year: 2030,
    cbsRate: null,
    ibsRate: null,
    ibsReferenceCoefficient: "0.20",
    issRemainingFactor: "0.80",
    pisCofinsExtinto: true,
    confirmed: false,
    legalBasis: "ADCT art. 128, II; LC 214/2025, arts. 368, 501 e 508",
    note:
      "IBS = referência do ano × 20%. ICMS e ISS a 80%. CBS na referência do ano (pode ser reduzida pelo art. 368), pendente de resolução.",
  },
  {
    year: 2031,
    cbsRate: null,
    ibsRate: null,
    ibsReferenceCoefficient: "0.30",
    issRemainingFactor: "0.70",
    pisCofinsExtinto: true,
    confirmed: false,
    legalBasis: "ADCT art. 128, III; LC 214/2025, arts. 361–365",
    note: "IBS = referência do ano × 30%. ICMS e ISS a 70%. CBS na referência do ano, pendente de resolução.",
  },
  {
    year: 2032,
    cbsRate: null,
    ibsRate: null,
    ibsReferenceCoefficient: "0.40",
    issRemainingFactor: "0.60",
    pisCofinsExtinto: true,
    confirmed: false,
    legalBasis: "ADCT art. 128, IV; LC 214/2025, arts. 361–365",
    note: "IBS = referência do ano × 40%. ICMS e ISS a 60%. CBS na referência do ano, pendente de resolução.",
  },
  {
    year: 2033,
    cbsRate: null,
    ibsRate: null,
    ibsReferenceCoefficient: "1",
    issRemainingFactor: "0",
    pisCofinsExtinto: true,
    confirmed: false,
    legalBasis: "ADCT art. 129; LC 214/2025, arts. 365 e 366",
    note:
      "IBS integral (referência do ano, 100%) e CBS na referência do ano, ambos pendentes de resolução. ICMS e ISS extintos (ADCT art. 129). " +
      "Referências de 2034 e 2035 iguais às de 2033 (art. 366).",
  },
];

const FIRST_YEAR = 2026;
const LAST_YEAR = 2033;
const CBS_REDUCTION_0_1_PP = new Decimal("0.001");

/** Lembrete fixo: a tabela é orientativa e não substitui ato normativo. */
export const TAX_TRANSITION_CALENDAR_DISCLAIMER =
  "Tabela orientativa baseada na LC 214/2025 (texto compilado) e na Res. Senado 61/2026: não homologa alíquotas nem substitui resolução do Senado Federal.";

/** Lista o cronograma oficial (2026–2033) para UI e testes, sem resolução de referências. */
export function listTaxTransitionSchedule(): TaxTransitionYearRule[] {
  return TAX_TRANSITION_SCHEDULE.map((rule) => ({ ...rule }));
}

function parseReference(value: DecimalString | number | undefined, name: "CBS" | "IBS"): Decimal | null {
  if (value === undefined || value === null || value === "") return null;
  const parsed = new Decimal(value);
  if (!parsed.isFinite() || parsed.isNegative() || parsed.gt(1)) {
    throw new Error(`TAX_CALENDAR_${name}_REFERENCE_INVALID`);
  }
  return parsed;
}

function baseRule(year: number): TaxTransitionYearRule {
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > LAST_YEAR) {
    throw new Error("TAX_CALENDAR_YEAR_OUT_OF_RANGE");
  }
  const rule = TAX_TRANSITION_SCHEDULE.find((item) => item.year === year);
  if (!rule) throw new Error("TAX_CALENDAR_YEAR_OUT_OF_RANGE");
  return rule;
}

/**
 * Resolve a regra do ano-calendário informado.
 *
 * Contrato:
 * - 2026: literal (0,9% + 0,1%), referências são ignoradas e emitem alerta.
 * - 2027: CBS = referência de 2027 (padrão 10,5%, Res. Senado 61/2026) − 0,1 p.p.; IBS literal 0,1%.
 *   Se `cbsReferenceRate` for informada, substitui a referência oficial e a alíquota é recalculada
 *   (acomoda a ADI 8071 e a edição de parâmetro por vigência).
 * - 2028: CBS = referência informada − 0,1 p.p. (obrigatória para resolver); IBS literal 0,1%.
 * - 2029–2033: CBS = referência informada; IBS = referência informada × coeficiente do ano
 *   (10% / 20% / 30% / 40% / 100%).
 * - Ano pendente sem referência NÃO lança erro: retorna `resolvable: false`, alíquota(s) `null`
 *   e alerta em `warnings`. Referência fora de [0, 1] lança `TAX_CALENDAR_*_REFERENCE_INVALID`;
 *   ano fora de 2026–2033 lança `TAX_CALENDAR_YEAR_OUT_OF_RANGE`.
 */
export function getTaxTransitionYearRule(
  year: number,
  options: TaxTransitionYearOptions = {},
): TaxTransitionYearResolution {
  const rule = baseRule(year);
  const cbsReference = parseReference(options.cbsReferenceRate, "CBS");
  const ibsReference = parseReference(options.ibsReferenceRate, "IBS");
  const warnings: Warning[] = [{
    code: "TAX_TRANSITION_CALENDAR_NOT_HOMOLOGATED",
    severity: "INFO",
    message: TAX_TRANSITION_CALENDAR_DISCLAIMER,
  }];
  let cbsRate: string | null = rule.cbsRate;
  let ibsRate: string | null = rule.ibsRate;
  let cbsPending = rule.cbsRate === null;
  let ibsPending = rule.ibsRate === null;
  let appliedCbsReference: string | null = null;
  let appliedIbsReference: string | null = null;

  if (year === 2026) {
    if (cbsReference || ibsReference) {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_REFERENCE_IGNORED",
        severity: "WARNING",
        message: "Em 2026 as alíquotas-teste são literais (CBS 0,9% e IBS 0,1%, LC 214/2025 arts. 346 e 343); referências informadas não alteram o ano.",
      });
    }
    warnings.push({
      code: "TAX_TRANSITION_CALENDAR_FIXED_YEAR_ONLY",
      severity: "INFO",
      message: "Somente 2026 e 2027 têm alíquotas fixadas em ato publicado; de 2028 em diante dependem de resolução do Senado Federal.",
    });
  } else if (year === 2027) {
    const reference = cbsReference ?? new Decimal("0.105");
    appliedCbsReference = reference.toString();
    cbsRate = reference.minus(CBS_REDUCTION_0_1_PP).toString();
    cbsPending = false;
    if (cbsReference) {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_2027_REFERENCE_OVERRIDE",
        severity: "WARNING",
        message: "A referência de CBS informada para 2027 substitui os 10,5% da Res. Senado 61/2026; a alíquota do ano foi recalculada (referência − 0,1 p.p.).",
      });
    }
    if (ibsReference) {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_REFERENCE_IGNORED",
        severity: "WARNING",
        message: "Em 2027 e 2028 o IBS é literal (0,05% estadual + 0,05% municipal, art. 344); a referência de IBS informada não altera o ano.",
      });
    }
    warnings.push({
      code: "TAX_TRANSITION_CALENDAR_FIXED_YEAR_ONLY",
      severity: "INFO",
      message: "Somente 2026 e 2027 têm alíquotas fixadas em ato publicado; de 2028 em diante dependem de resolução do Senado Federal.",
    });
  } else if (year === 2028) {
    if (cbsReference) {
      const reduced = cbsReference.minus(CBS_REDUCTION_0_1_PP);
      if (reduced.isNegative()) throw new Error("TAX_CALENDAR_CBS_REFERENCE_INVALID");
      appliedCbsReference = cbsReference.toString();
      cbsRate = reduced.toString();
      cbsPending = false;
    } else {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_REFERENCE_PENDING",
        severity: "WARNING",
        message: "CBS de 2028 pendente: informe a alíquota de referência do ano (fixação pelo Senado até 31/10/2027; cobrança = referência − 0,1 p.p.).",
      });
    }
    if (ibsReference) {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_REFERENCE_IGNORED",
        severity: "WARNING",
        message: "Em 2028 o IBS é literal (0,05% estadual + 0,05% municipal, art. 344); a referência de IBS informada não altera o ano.",
      });
    }
  } else {
    // 2029–2033: CBS = referência do ano; IBS = referência do ano × coeficiente.
    if (cbsReference) {
      appliedCbsReference = cbsReference.toString();
      cbsRate = cbsReference.toString();
      cbsPending = false;
    } else {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_REFERENCE_PENDING",
        severity: "WARNING",
        message: `CBS de ${year} pendente: informe a alíquota de referência do ano, fixada pelo Senado até 31/10 do ano anterior.`,
      });
    }
    if (ibsReference) {
      appliedIbsReference = ibsReference.toString();
      ibsRate = ibsReference.times(rule.ibsReferenceCoefficient ?? "1").toString();
      ibsPending = false;
    } else {
      warnings.push({
        code: "TAX_TRANSITION_CALENDAR_REFERENCE_PENDING",
        severity: "WARNING",
        message: `IBS de ${year} pendente: informe a alíquota de referência do ano (coeficiente de transição ${rule.ibsReferenceCoefficient ?? "1"}).`,
      });
    }
  }

  const resolvable = !cbsPending && !ibsPending;
  if (!resolvable && year >= 2028 && !cbsReference && !ibsReference) {
    warnings.push({
      code: "TAX_TRANSITION_CALENDAR_PENDING_SINCE_2028",
      severity: "WARNING",
      message: "Ano de 2028 em diante sem alíquota de referência informada: use o cronograma apenas como orientação e preencha o parâmetro por vigência.",
    });
  }

  return {
    ...rule,
    cbsRate,
    ibsRate,
    confirmed: rule.confirmed,
    resolvable,
    cbsReferenceRate: appliedCbsReference,
    ibsReferenceRate: appliedIbsReference,
    cbsPending,
    ibsPending,
    warnings,
  };
}
