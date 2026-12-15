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
  /** Explicit override; when omitted, the demo calculation uses salaryBase as an orientative default. */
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
  employeeCoparticipationMode?: "AMOUNT" | "PERCENT";
  employeeCoparticipationRate?: DecimalString;
  transportModes?: Array<{ id: string; mode: string; fare: DecimalString; tripsPerDay: DecimalString | number }>;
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

export interface RenewalOptions {
  year?: number;
  zeroWorkedNotice?: boolean;
  zeroWorkedNoticeReflexes?: boolean;
  residualIndemnifiedNoticeFactor?: DecimalString | number;
  zeroAmortizableInputs?: boolean;
  amortizableInputCategories?: string[];
}

export interface RenewalRubricDelta {
  module: string;
  code: string;
  label: string;
  baseValue: DecimalString;
  renewedValue: DecimalString;
  difference: DecimalString;
  economy: DecimalString;
}

export interface RenewalProjection {
  year: number;
  baseMonthlyTotal: DecimalString;
  renewedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  monthlyEconomy: DecimalString;
  baseAnnualTotal: DecimalString;
  renewedAnnualTotal: DecimalString;
  annualDifference: DecimalString;
  annualEconomy: DecimalString;
  rubrics: RenewalRubricDelta[];
  baseResult: CalculationResult;
  renewedResult: CalculationResult;
  renewedInput: CalculationInput;
  warnings: Warning[];
}

export interface LinkedAccountOptions {
  monthsPerYear?: DecimalString | number;
}

export interface LinkedAccountPostResult {
  postId: string;
  code: string;
  employees: DecimalString;
  remuneration: DecimalString;
  thirteenthSalary: DecimalString;
  vacationPlusThird: DecimalString;
  fgtsTerminationFine: DecimalString;
  module22EffectiveRate: DecimalString;
  module22Incidence: DecimalString;
  monthlyRetentionPerEmployee: DecimalString;
  monthlyRetentionContract: DecimalString;
  annualRetentionContract: DecimalString;
}

export interface LinkedAccountResult {
  posts: LinkedAccountPostResult[];
  monthlyRetention: DecimalString;
  annualRetention: DecimalString;
  warnings: Warning[];
  sourceResult: CalculationResult;
}

export interface RepactuationBenefitsOverride {
  transportFare?: DecimalString | number;
  transportTripsPerDay?: DecimalString | number;
  foodAllowance?: DecimalString | number;
  employeeCoparticipation?: DecimalString | number;
}

export interface RepactuationOptions {
  newSalaryBaseByPost?: Record<string, DecimalString | number>;
  newBenefitsByPost?: Record<string, RepactuationBenefitsOverride>;
  inputIndex?: DecimalString | number;
  inputIndexByPost?: Record<string, DecimalString | number>;
  retroactiveMonths: number;
}

export interface RepactuationPostResult {
  postId: string;
  code: string;
  currentMonthly: DecimalString;
  revisedMonthly: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
}

export interface RepactuationResult {
  retroactiveMonths: number;
  currentMonthlyTotal: DecimalString;
  revisedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
  posts: RepactuationPostResult[];
  currentResult: CalculationResult;
  revisedResult: CalculationResult;
  revisedInput: CalculationInput;
  warnings: Warning[];
}

/** Strict price readjustment by index. Rates are fractions (4% = 0.04). */
export interface ReadjustmentOptions {
  indexRate: DecimalString | number;
  retroactiveMonths?: number;
  /** Selects the modeled base. Omission leaves the base unresolved. */
  base?: "CONTRACT_TOTAL";
}

export interface ReadjustmentPostResult {
  postId: string;
  code: string;
  currentMonthly: DecimalString;
  adjustedMonthly: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
}

export interface ReadjustmentResult {
  indexRate: DecimalString;
  base?: "CONTRACT_TOTAL";
  retroactiveMonths: number;
  currentMonthlyTotal: DecimalString;
  adjustedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  annualDifference: DecimalString;
  retroactiveDifference: DecimalString;
  posts: ReadjustmentPostResult[];
  currentResult: CalculationResult;
  warnings: Warning[];
}

/** Minimal composition for contracts paid by service unit, without a labor PCFP. */
export interface SemDemoServiceItemInput {
  id: string;
  description: string;
  unit: string;
  monthlyQuantity: DecimalString | number;
  unitPrice: DecimalString | number;
  priceSource?: string;
}

export interface SemDemoCalculationInput {
  regime: "SEM_DEMO";
  calculationId: string;
  referenceDate: string;
  durationMonths: number;
  items: SemDemoServiceItemInput[];
}

export interface SemDemoServiceItemResult {
  id: string;
  description: string;
  unit: string;
  monthlyQuantity: DecimalString;
  unitPrice: DecimalString;
  directMonthlyCost: DecimalString;
  priceSource?: string;
}

export interface SemDemoCalculationResult {
  calculationId: string;
  engineVersion: string;
  status: "VALID" | "VALID_WITH_WARNINGS" | "INVALID";
  items: SemDemoServiceItemResult[];
  directMonthlyTotal: DecimalString;
  monthlyTotal: DecimalString;
  contractTotal: DecimalString;
  warnings: Warning[];
  validationErrors: ValidationError[];
}

export interface TaxTransitionOptions {
  enabled?: boolean;
  targetRate?: DecimalString | number;
  includeInIssBase?: boolean;
  currentRegime?: TaxProfile["type"];
  hybridRegime?: boolean;
  /** Estimated share of Module 5 input costs eligible for credits (0–1). */
  creditableInputShare?: DecimalString | number;
  /** User supplied effective credit as a share of eligible input value (0–1). */
  effectiveCreditRate?: DecimalString | number;
  /** Remaining effective Simples load retained in the hybrid scenario (0–1). */
  hybridRetainedTaxRate?: DecimalString | number;
}

export interface TaxTransitionPostResult {
  postId: string;
  code: string;
  employees: DecimalString;
  laborMonthly: DecimalString;
  inputsMonthly: DecimalString;
  laborSharePercent: DecimalString;
  inputsSharePercent: DecimalString;
  currentMonthly: DecimalString;
  simulatedMonthly: DecimalString;
  monthlyDifference: DecimalString;
  monthlyChangePercent: DecimalString | null;
  currentAnnual: DecimalString;
  simulatedAnnual: DecimalString;
  annualDifference: DecimalString;
  annualChangePercent: DecimalString | null;
  creditableInputsMonthly: DecimalString;
  effectiveCreditMonthly: DecimalString;
}

export interface TaxTransitionProjection {
  targetRate: DecimalString;
  includeInIssBase: boolean;
  currentRegime: TaxProfile["type"];
  hybridRegime: boolean;
  creditableInputShare: DecimalString;
  effectiveCreditRate: DecimalString;
  hybridRetainedTaxRate: DecimalString;
  currentMonthlyTotal: DecimalString;
  simulatedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  monthlyChangePercent: DecimalString | null;
  currentAnnualTotal: DecimalString;
  simulatedAnnualTotal: DecimalString;
  annualDifference: DecimalString;
  annualChangePercent: DecimalString | null;
  laborMonthlyTotal: DecimalString;
  inputsMonthlyTotal: DecimalString;
  laborSharePercent: DecimalString;
  inputsSharePercent: DecimalString;
  creditableInputsMonthly: DecimalString;
  effectiveCreditMonthly: DecimalString;
  posts: TaxTransitionPostResult[];
  warnings: Warning[];
}

export type Money = DecimalInstance;
