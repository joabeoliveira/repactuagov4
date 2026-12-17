import { Decimal } from "../../dist/src/engine/index.js";
import type { CalculationInput, CalculationResult } from "@/engine/types";

export type ProcurementMode = "LICITACAO" | "DISPENSA" | "SRP";

export type DispensaHypothesis = "VALOR_SERVICOS" | "EMERGENCIAL" | "OUTRA";

export type ProcurementSettings = {
  mode: ProcurementMode;
  dispensa: {
    hypothesis: DispensaHypothesis;
    valueLimit: string;
    legalBasisNote: string;
  };
  srp: {
    maxQuantityByPost: Record<string, string>;
    ataMonths: number;
    minQuantityByPost?: Record<string, string>;
  };
};

export const DEFAULT_DISPENSA_VALUE_LIMIT = "62725.59";
export const DEFAULT_DISPENSA_LIMIT_NOTE =
  "valor atualizado pelo Decreto nº 12.343/2024 (vigência 2025); confirme o decreto vigente";
export const DEFAULT_SRP_ATA_MONTHS = 12;

export function createDefaultProcurementSettings(mode: ProcurementMode = "LICITACAO"): ProcurementSettings {
  return {
    mode,
    dispensa: {
      hypothesis: "VALOR_SERVICOS",
      valueLimit: DEFAULT_DISPENSA_VALUE_LIMIT,
      legalBasisNote: "",
    },
    srp: {
      maxQuantityByPost: {},
      ataMonths: DEFAULT_SRP_ATA_MONTHS,
      minQuantityByPost: {},
    },
  };
}

export function procurementModeLabel(mode: ProcurementMode): string {
  switch (mode) {
    case "LICITACAO":
      return "Licitação";
    case "DISPENSA":
      return "Dispensa de licitação";
    case "SRP":
      return "Sistema de Registro de Preços (SRP)";
  }
}

export function dispensaHypothesisLabel(hypothesis: DispensaHypothesis): string {
  switch (hypothesis) {
    case "VALOR_SERVICOS":
      return "Por valor · art. 75, II, Lei 14.133/2021";
    case "EMERGENCIAL":
      return "Emergencial · art. 75, VIII, Lei 14.133/2021";
    case "OUTRA":
      return "Outra hipótese legal";
  }
}

function parseNonNegativeDecimal(raw: string): Decimal | null {
  const normalized = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  try {
    const parsed = new Decimal(normalized);
    return parsed.isFinite() && parsed.gte(0) ? parsed : null;
  } catch {
    return null;
  }
}

export type DispensaEvaluation = {
  hypothesis: DispensaHypothesis;
  estimatedMonthlyTotal: string;
  estimatedContractTotal: string;
  durationMonths: number;
  limitValue: string | null;
  limitStatus: "WITHIN_LIMIT" | "ABOVE_LIMIT" | "INVALID_LIMIT" | "NOT_APPLICABLE";
  limitDifference: string | null;
  emergencialExceeds12Months: boolean;
};

export function evaluateDispensa(
  dispensa: ProcurementSettings["dispensa"],
  input: CalculationInput,
  result: CalculationResult,
): DispensaEvaluation {
  const monthly = new Decimal(result.contracts[0]?.totalMonthly ?? "0");
  const durationMonths = input.contract.durationMonths;
  const contractTotal = monthly.times(durationMonths);
  const emergencialExceeds12Months = dispensa.hypothesis === "EMERGENCIAL" && durationMonths > 12;

  if (dispensa.hypothesis !== "VALOR_SERVICOS") {
    return {
      hypothesis: dispensa.hypothesis,
      estimatedMonthlyTotal: monthly.toFixed(2),
      estimatedContractTotal: contractTotal.toFixed(2),
      durationMonths,
      limitValue: null,
      limitStatus: "NOT_APPLICABLE",
      limitDifference: null,
      emergencialExceeds12Months,
    };
  }

  const limit = parseNonNegativeDecimal(dispensa.valueLimit);
  if (!limit) {
    return {
      hypothesis: dispensa.hypothesis,
      estimatedMonthlyTotal: monthly.toFixed(2),
      estimatedContractTotal: contractTotal.toFixed(2),
      durationMonths,
      limitValue: null,
      limitStatus: "INVALID_LIMIT",
      limitDifference: null,
      emergencialExceeds12Months,
    };
  }

  const within = contractTotal.lte(limit);
  return {
    hypothesis: dispensa.hypothesis,
    estimatedMonthlyTotal: monthly.toFixed(2),
    estimatedContractTotal: contractTotal.toFixed(2),
    durationMonths,
    limitValue: limit.toFixed(2),
    limitStatus: within ? "WITHIN_LIMIT" : "ABOVE_LIMIT",
    limitDifference: contractTotal.minus(limit).toFixed(2),
    emergencialExceeds12Months,
  };
}

export type SrpPostEvaluation = {
  postId: string;
  code: string;
  role: string;
  unitMonthlyPrice: string;
  planQuantity: string;
  minQuantity: string;
  maxQuantity: string;
  maxMonthlyValue: string;
  maxAtaValue: string;
  minExceedsMax: boolean;
};

export type SrpEvaluation = {
  ataMonths: number;
  posts: SrpPostEvaluation[];
  totalMonthlyMax: string;
  totalAtaValue: string;
};

export function evaluateSrp(
  srp: ProcurementSettings["srp"],
  input: CalculationInput,
  result: CalculationResult,
): SrpEvaluation {
  const ataMonths = Number.isInteger(srp.ataMonths) && srp.ataMonths > 0 ? srp.ataMonths : DEFAULT_SRP_ATA_MONTHS;
  const resultPosts = new Map((result.contracts[0]?.posts ?? []).map((post) => [post.postId, post]));

  let totalMonthlyMax = new Decimal(0);
  let totalAtaValue = new Decimal(0);

  const posts: SrpPostEvaluation[] = input.posts.map((post) => {
    const postResult = resultPosts.get(post.id);
    const unitPrice = new Decimal(postResult?.costPerPost ?? "0");
    const rawMin = srp.minQuantityByPost?.[post.id] ?? "0";
    const rawMax = srp.maxQuantityByPost[post.id] ?? post.quantity;
    const minQty = parseNonNegativeDecimal(rawMin) ?? new Decimal(0);
    const maxQty = parseNonNegativeDecimal(rawMax) ?? new Decimal(0);

    const maxMonthly = unitPrice.times(maxQty);
    const maxAta = maxMonthly.times(ataMonths);

    totalMonthlyMax = totalMonthlyMax.plus(maxMonthly);
    totalAtaValue = totalAtaValue.plus(maxAta);

    return {
      postId: post.id,
      code: post.code,
      role: post.role || post.code,
      unitMonthlyPrice: unitPrice.toFixed(2),
      planQuantity: post.quantity,
      minQuantity: rawMin,
      maxQuantity: rawMax,
      maxMonthlyValue: maxMonthly.toFixed(2),
      maxAtaValue: maxAta.toFixed(2),
      minExceedsMax: minQty.gt(maxQty),
    };
  });

  return {
    ataMonths,
    posts,
    totalMonthlyMax: totalMonthlyMax.toFixed(2),
    totalAtaValue: totalAtaValue.toFixed(2),
  };
}

export function formatProcurementSummaryText(
  settings: ProcurementSettings,
  input: CalculationInput,
  result: CalculationResult,
  formatCurrency: (value: string) => string,
): { title: string; detail: string; status: "info" | "ok" | "warning" } {
  if (settings.mode === "LICITACAO") {
    return {
      title: "Licitação",
      detail: "Modalidade ordinária · contratação direta do quantitativo da planilha",
      status: "info",
    };
  }

  if (settings.mode === "DISPENSA") {
    if (result.status === "INVALID") {
      return {
        title: "Dispensa",
        detail: `${dispensaHypothesisLabel(settings.dispensa.hypothesis)} · aguardando cálculo válido`,
        status: "warning",
      };
    }
    const evaluation = evaluateDispensa(settings.dispensa, input, result);
    if (settings.dispensa.hypothesis === "VALOR_SERVICOS") {
      if (evaluation.limitStatus === "WITHIN_LIMIT") {
        return {
          title: "Dispensa",
          detail: "Dentro do limite",
          status: "ok",
        };
      }
      if (evaluation.limitStatus === "ABOVE_LIMIT") {
        return {
          title: "Dispensa",
          detail: "Acima do limite",
          status: "warning",
        };
      }
      return {
        title: "Dispensa",
        detail: "Informe um limite válido",
        status: "warning",
      };
    }
    if (settings.dispensa.hypothesis === "EMERGENCIAL") {
      return {
        title: "Dispensa · Emergencial",
        detail: evaluation.emergencialExceeds12Months ? "Vigência acima de 12 meses" : "Dentro do prazo de 12 meses",
        status: evaluation.emergencialExceeds12Months ? "warning" : "info",
      };
    }
    return {
      title: "Dispensa",
      detail: settings.dispensa.legalBasisNote.trim() || "Outra hipótese legal",
      status: "info",
    };
  }

  if (result.status === "INVALID") {
    return {
      title: "SRP",
      detail: "Aguardando cálculo válido para estimar a ata",
      status: "warning",
    };
  }
  const srp = evaluateSrp(settings.srp, input, result);
  return {
    title: "SRP",
    detail: `valor estimado da ata ${formatCurrency(srp.totalAtaValue)} (${srp.ataMonths} meses)`,
    status: "info",
  };
}
