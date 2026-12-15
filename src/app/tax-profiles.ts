import { Decimal } from "../../dist/src/engine/index.js";
import type { TaxProfile } from "@/engine/types";

export type AvailableTaxProfile = Extract<
  TaxProfile,
  { type: "LUCRO_PRESUMIDO" | "LUCRO_REAL" | "SIMPLES_ANEXO_IV" | "DESONERADO_CPRB" }
>;
export type AvailableTaxProfileType = AvailableTaxProfile["type"];
type SimplesProfile = Extract<TaxProfile, { type: "SIMPLES_ANEXO_IV" }>;
type CprbProfile = Extract<TaxProfile, { type: "DESONERADO_CPRB" }>;

export function createTaxProfileDrafts(): Record<AvailableTaxProfileType, AvailableTaxProfile> {
  return {
    LUCRO_PRESUMIDO: { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    LUCRO_REAL: { type: "LUCRO_REAL", effectivePis: "0.0165", effectiveCofins: "0.076" },
    // DAS demonstrativo (faixa inicial): as parcelas PIS e COFINS informadas formam o DAS.
    SIMPLES_ANEXO_IV: { type: "SIMPLES_ANEXO_IV", pis: "0", cofins: "0.045" },
    // CPRB demonstrativa (faixa inicial) sem reoneração da folha.
    DESONERADO_CPRB: { type: "DESONERADO_CPRB", cprb: "0.01", reoneration: "0" },
  };
}

export function updateProfileRate(profile: AvailableTaxProfile, field: "pis" | "cofins", rate: string): AvailableTaxProfile {
  if (profile.type === "LUCRO_REAL") {
    return field === "pis" ? { ...profile, effectivePis: rate } : { ...profile, effectiveCofins: rate };
  }
  if (profile.type === "DESONERADO_CPRB") return profile;
  return { ...profile, [field]: rate };
}

/** Total do DAS informado no perfil Simples (soma das parcelas PIS e COFINS). */
export function simplesDasRate(profile: SimplesProfile): string {
  return new Decimal(profile.pis).plus(profile.cofins).toString();
}

export function updateSimplesDas(profile: AvailableTaxProfile, rate: string): AvailableTaxProfile {
  return profile.type === "SIMPLES_ANEXO_IV" ? { ...profile, pis: "0", cofins: rate } : profile;
}

export function updateCprbRate(profile: AvailableTaxProfile, field: "cprb" | "reoneration", rate: string): AvailableTaxProfile {
  return profile.type === "DESONERADO_CPRB" ? ({ ...profile, [field]: rate } as CprbProfile) : profile;
}
