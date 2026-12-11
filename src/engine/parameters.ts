import { Decimal } from "./decimal.js";
import type { CalculationInput, LegalParameter, Warning } from "./types.js";

export class ParameterResolver {
  private readonly params: LegalParameter[];
  public readonly warnings: Warning[] = [];

  constructor(private readonly input: CalculationInput) {
    this.params = input.parameters.filter((parameter) => isInForce(parameter, input.referenceDate, input.contract.municipalityId, input.taxProfile.type));
  }

  get(code: string, required = true): { value: Decimal; parameter?: LegalParameter } {
    const parameter = this.params.find((item) => item.code === code && item.status !== "REVOKED");
    if (!parameter) {
      if (required) this.warnings.push({ code: "PARAMETER_NOT_HOMOLOGATED", severity: "WARNING", message: `Parâmetro ${code} não foi resolvido na vigência informada.` });
      return { value: new Decimal(0) };
    }
    if (parameter.status !== "HOMOLOGATED") this.warnings.push({ code: "PARAMETER_NOT_HOMOLOGATED", severity: "WARNING", message: `Parâmetro ${code} não está homologado.` });
    return { value: new Decimal(parameter.value), parameter };
  }

  snapshotId(): string {
    return this.params.map((item) => `${item.id}:${item.code}:${item.value}`).sort().join("|") || "empty-parameter-snapshot";
  }

  taxProfile() {
    return this.input.taxProfile;
  }
}

function isInForce(parameter: LegalParameter, date: string, municipalityId: string, regime: string): boolean {
  return parameter.effectiveFrom <= date && (!parameter.effectiveTo || parameter.effectiveTo >= date) &&
    (!parameter.municipalityId || parameter.municipalityId === municipalityId) && (!parameter.regime || parameter.regime === regime);
}
