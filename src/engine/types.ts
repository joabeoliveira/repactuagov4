import type { DecimalInstance } from "./decimal.js";

export type DecimalString = string;
export type Regime = "DEMO" | "SEM_DEMO";
export type TaxProfile =
  | { type: "LUCRO_REAL"; effectivePis: DecimalString; effectiveCofins: DecimalString }
  | { type: "LUCRO_PRESUMIDO"; pis: DecimalString; cofins: DecimalString }
  | { type: "SIMPLES_ANEXO_IV"; pis: DecimalString; cofins: DecimalString }
  | { type: "DESONERADO_CPRB"; cprb: DecimalString; reoneration: DecimalString };

export interface ContractInput {
  municipalityId: string;
  issRate: DecimalString;
  durationMonths: number;
  workingDaysPerMonth: DecimalString | number;
}

export interface LegalParameter {
  id: string;
  code: string;
  value: DecimalString;
  unit?: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  regime?: string;
  municipalityId?: string;
  activity?: string;
  source?: string;
  legalReference?: string;
  status?: "DRAFT" | "HOMOLOGATED" | "REVOKED";
  /** Base selector used by contribution and replacement parameters. */
  base?: "SALARY_BASE" | "MODULE1" | "MODULE1_PLUS_21" | "FGTS_BASE" | "CUSTOM";
}

export interface AllowancesInput {
  insalubrityRate: DecimalString;
  insalubrityBase?: DecimalString;
  dangerRate: DecimalString;
  nightRate: DecimalString;
  nightBase?: DecimalString;
  reducedNightHourValue?: DecimalString;
  other?: Array<{ code: string; label: string; value: DecimalString; eligibleForCharges?: boolean }>;
}

export interface BenefitsInput {
  transportFare: DecimalString;
  transportTripsPerDay: DecimalString | number;
  foodAllowance: DecimalString;
  employeeCoparticipation: DecimalString;
  transportRoute?: string;
  agreementReference?: string;
  other?: Array<{ code: string; label: string; value: DecimalString }>;
}

export interface ReplacementInput {
  vacationSubstitute: boolean;
  intradaySubstitute: boolean;
  legalAbsence?: boolean;
  paternity?: boolean;
  accident?: boolean;
  maternity?: boolean;
}

export interface InputItem {
  id?: string;
  code?: string;
  label?: string;
  category?: string;
  postId?: string;
  allocation?: "EMPLOYEE" | "POST" | "GLOBAL";
  eligiblePostIds?: string[];
  allocationReason?: string;
  quantity: DecimalString;
  unitValue: DecimalString;
  /** Mantido para compatibilidade com planilhas e snapshots antigos; só equipamentos usam este valor. */
  residualValue?: DecimalString;
  usefulLifeMonths?: DecimalString;
  priceSource?: string;
  /** Date stated by a source; it is distinct from the user's research/verification date. */
  sourceDate?: string;
  researchedAt?: string;
  unit?: string;
  technicalSpecification?: string;
  replacementFrequencyMonths?: DecimalString;
  sizeReference?: string;
  certificateNumber?: string;
  certificateExpiresAt?: string;
}

export interface PostInput {
  id: string;
  code: string;
  role: string;
  quantity: DecimalString;
  schedule: string;
  coverageFactor: DecimalString;
  salaryBase: DecimalString;
  cctId?: string;
  allowances: AllowancesInput;
  benefits: BenefitsInput;
  replacement: ReplacementInput;
  inputs?: InputItem[];
}

export interface CalculationInput {
  calculationId: string;
  referenceDate: string;
  regime: Regime;
  taxProfile: TaxProfile;
  contract: ContractInput;
  parameters: LegalParameter[];
  posts: PostInput[];
  globalInputs: InputItem[];
}

export interface Warning {
  code: string;
  severity: "INFO" | "WARNING";
  message: string;
  entityId?: string;
  justification?: string;
}

export interface ValidationError {
  code: string;
  message: string;
  path?: string;
}

export interface RubricResult {
  code: string;
  label: string;
  module: string;
  base: DecimalString;
  rate?: DecimalString;
  value: DecimalString;
  formula: string;
  legalReferences: string[];
  parameterIds: string[];
}

export interface ModuleResult {
  code: string;
  label: string;
  total: DecimalString;
  rubrics: RubricResult[];
}

export interface PostResult {
  postId: string;
  code: string;
  role: string;
  quantity: DecimalString;
  coverageFactor: DecimalString;
  modules: ModuleResult[];
  contractModules?: ModuleResult[];
  employeeCost: DecimalString;
  costPerPost: DecimalString;
  contractCost: DecimalString;
}

export interface ContractResult {
  totalMonthly: DecimalString;
  posts: PostResult[];
  modules: ModuleResult[];
}

export interface CalculationTrace {
  entityId: string;
  inputSnapshot: Record<string, unknown>;
  rubrics: RubricResult[];
}

export interface CalculationResult {
  calculationId: string;
  engineVersion: string;
  parameterSnapshotId: string;
  status: "VALID" | "VALID_WITH_WARNINGS" | "INVALID";
  contracts: ContractResult[];
  warnings: Warning[];
  validationErrors: ValidationError[];
  calculationTrace: CalculationTrace[];
}

export interface PcfpCalculator {
  calculate(input: CalculationInput): CalculationResult;
}

export type Money = DecimalInstance;
