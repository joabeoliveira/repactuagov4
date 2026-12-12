import type { TaxProfile } from "@/engine/types";

export type AvailableTaxProfile = Extract<TaxProfile, { type: "LUCRO_PRESUMIDO" | "LUCRO_REAL" }>;
export type AvailableTaxProfileType = AvailableTaxProfile["type"];

export function createTaxProfileDrafts(): Record<AvailableTaxProfileType, AvailableTaxProfile> {
  return {
    LUCRO_PRESUMIDO: { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    LUCRO_REAL: { type: "LUCRO_REAL", effectivePis: "0.0165", effectiveCofins: "0.076" },
  };
}

export function updateProfileRate(profile: AvailableTaxProfile, field: "pis" | "cofins", rate: string): AvailableTaxProfile {
  if (profile.type === "LUCRO_REAL") {
    return field === "pis" ? { ...profile, effectivePis: rate } : { ...profile, effectiveCofins: rate };
  }
  return { ...profile, [field]: rate };
}
