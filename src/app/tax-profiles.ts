import type { TaxProfile } from "@/engine/types";

export type AvailableTaxProfile = Extract<TaxProfile, { type: "LUCRO_PRESUMIDO" | "LUCRO_REAL" | "SIMPLES_ANEXO_IV" | "DESONERADO_CPRB" }>;
export type AvailableTaxProfileType = AvailableTaxProfile["type"];
export type TaxProfileRateField = "pis" | "cofins" | "cprb" | "reoneration";

export function createTaxProfileDrafts(): Record<AvailableTaxProfileType, AvailableTaxProfile> {
  return {
    LUCRO_PRESUMIDO: { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    LUCRO_REAL: { type: "LUCRO_REAL", effectivePis: "0.0165", effectiveCofins: "0.076" },
    // Zero values are intentionally neutral placeholders, not statutory rates.
    SIMPLES_ANEXO_IV: { type: "SIMPLES_ANEXO_IV", pis: "0", cofins: "0" },
    DESONERADO_CPRB: { type: "DESONERADO_CPRB", cprb: "0", reoneration: "0" },
  };
}

export function updateProfileRate(profile: AvailableTaxProfile, field: TaxProfileRateField, rate: string): AvailableTaxProfile {
  if (profile.type === "LUCRO_REAL") {
    if (field === "pis") return { ...profile, effectivePis: rate };
    if (field === "cofins") return { ...profile, effectiveCofins: rate };
    return profile;
  }
  if (profile.type === "DESONERADO_CPRB") {
    if (field === "cprb") return { ...profile, cprb: rate };
    if (field === "reoneration") return { ...profile, reoneration: rate };
    return profile;
  }
  if (field === "pis" || field === "cofins") return { ...profile, [field]: rate };
  return profile;
}
