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

/**
 * Linha do cronograma oficial de transição CBS/IBS (LC nº 214/2025, texto
 * compilado com a LC nº 227/2026; EC nº 132/2023 — ADCT arts. 125–130; e
 * Resolução do Senado nº 61/2026). Consulta das fontes: 15/12/2026.
 *
 * Nenhum percentual de 2028 em diante é embutido como constante: campos `null`
 * dependem de resolução do Senado ainda não publicada (ou de referência
 * informada pelo usuário na resolução do ano).
 */
export interface TaxTransitionYearRule {
  /** Ano-calendário (2026 a 2033). */
  year: number;
  /** Alíquota da CBS como fração (0.009 = 0,9%) ou `null` enquanto pendente. */
  cbsRate: DecimalString | null;
  /** Alíquota total do IBS como fração (estadual + municipal) ou `null` enquanto pendente. */
  ibsRate: DecimalString | null;
  /** Fração da alíquota de referência do IBS aplicável no ano (2029–2033); `null` quando o IBS é literal (2026–2028). */
  ibsReferenceCoefficient: DecimalString | null;
  /** Fração da alíquota de ISS vigente em 31/12/2028 ainda devida no ano (1 = integral; 0 = extinto). */
  issRemainingFactor: DecimalString;
  /** `true` quando PIS/COFINS estão extintos (ADCT art. 126, II — a partir de 2027). */
  pisCofinsExtinto: boolean;
  /** `true` somente quando todas as alíquotas do ano estão fixadas em ato normativo publicado (2026 e 2027). */
  confirmed: boolean;
  /** Base legal curta e rastreável. */
  legalBasis: string;
  /** Observação de transição do ano (compensação, redutor, extinção etc.). */
  note: string;
}

/** Referências de alíquota informadas para resolver anos pendentes do cronograma. */
export interface TaxTransitionYearOptions {
  /** Alíquota de referência da CBS do ano, como fração (ex.: 0.105 = 10,5%). Em 2027 substitui a da Res. Senado 61/2026. */
  cbsReferenceRate?: DecimalString | number;
  /** Alíquota de referência (total) do IBS do ano, como fração (ex.: 0.187 = 18,7% — estimativa CGIBS, não vinculante). */
  ibsReferenceRate?: DecimalString | number;
}

/**
 * Regra do ano resolvida. Quando o ano depende de resolução do Senado ainda
 * não publicada e a referência não foi informada, o retorno traz
 * `resolvable: false` (não lança erro) e a alíquota correspondente fica `null`.
 */
export interface TaxTransitionYearResolution extends TaxTransitionYearRule {
  /** `false` quando ao menos uma alíquota do ano segue pendente sem referência informada. */
  resolvable: boolean;
  /** Referência de CBS efetivamente aplicada (fração) ou `null`. */
  cbsReferenceRate: DecimalString | null;
  /** Referência de IBS efetivamente aplicada (fração) ou `null`. */
  ibsReferenceRate: DecimalString | null;
  /** `true` quando a CBS do ano depende de referência (pendente na tabela). */
  cbsPending: boolean;
  /** `true` quando o IBS do ano depende de referência (2029 em diante). */
  ibsPending: boolean;
  /** Alertas sobre pendências, anos fixos e limites da tabela (não homologa nem substitui resolução do Senado). */
  warnings: Warning[];
}

/**
 * Reajuste em sentido estrito (art. 25, § 7º, da Lei nº 14.133/2021): índice
 * aplicado após o interregno mínimo de 12 meses contado da data-base.
 */
export interface ReadjustmentOptions {
  /** Nome do índice aplicado (IPCA, INPC, IGP-M, setorial...). */
  indexName?: string;
  /** Índice acumulado no período, como fração (ex.: 0.0453 = 4,53%). */
  indexRate: DecimalString | number;
  /** Data-base do reajuste (padrão: data do orçamento estimado). */
  baseDate?: string;
  /** Competência da aplicação do índice (YYYY-MM-DD). */
  applicationDate: string;
  /** Estende o índice à mão de obra (padrão false em DEMO — evita bis in idem). */
  applyToLabor?: boolean;
  retroactiveMonths?: number;
}

export interface ReadjustmentPostResult {
  postId: string;
  code: string;
  currentMonthly: DecimalString;
  readjustedMonthly: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
}

export interface ReadjustmentResult {
  indexName: string;
  indexRate: DecimalString;
  baseDate: string;
  applicationDate: string;
  monthsBetween: number;
  applyToLabor: boolean;
  retroactiveMonths: number;
  currentMonthlyTotal: DecimalString;
  readjustedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
  annualDifference: DecimalString;
  posts: ReadjustmentPostResult[];
  currentResult: CalculationResult;
  readjustedResult: CalculationResult;
  readjustedInput: CalculationInput;
  warnings: Warning[];
}

/** Variações documentadas por componente no reequilíbrio/revisão. */
export interface ReequilibriumVariations {
  labor?: DecimalString | number;
  benefits?: DecimalString | number;
  inputs?: DecimalString | number;
}

export interface ReequilibriumOptions {
  variations: ReequilibriumVariations;
  retroactiveMonths?: number;
  cause?: string;
  justification?: string;
}

export interface ReequilibriumResult {
  retroactiveMonths: number;
  cause: string;
  justification: string;
  laborVariation: DecimalString;
  benefitsVariation: DecimalString;
  inputsVariation: DecimalString;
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

/** Resultado mensal do cálculo por competência (RF02 — vigência de parâmetros). */
export interface CompetenceMonthResult {
  /** Competência no formato AAAA-MM. */
  competence: string;
  referenceDate: string;
  totalMonthly: DecimalString;
  status: CalculationResult["status"];
}

export interface CompetenceResult {
  months: CompetenceMonthResult[];
  totalPeriod: DecimalString;
  /** Indica se houve variação de valor entre competências (ex.: transição CBS/IBS). */
  variesByCompetence: boolean;
  warnings: Warning[];
  results: CalculationResult[];
}

/** Item de serviço do regime Sem DEMO (PRD, Passo 2 — modo enxuto). */
export interface ServiceItemInput {
  id: string;
  code: string;
  description: string;
  /** Unidade de medida: HORA_TECNICA, M2, CHAMADO, UNIDADE, KM ou outra. */
  unit: string;
  monthlyQuantity: DecimalString;
  directUnitCost: DecimalString;
}

export interface ServiceItemResult {
  id: string;
  code: string;
  description: string;
  unit: string;
  monthlyQuantity: DecimalString;
  directUnitCost: DecimalString;
  directMonthlyCost: DecimalString;
}

export interface ServicePlanInput {
  calculationId: string;
  referenceDate: string;
  taxProfile: TaxProfile;
  contract: ContractInput;
  parameters: LegalParameter[];
  items: ServiceItemInput[];
}

export interface ServicePlanResult {
  calculationId: string;
  engineVersion: string;
  status: "VALID" | "VALID_WITH_WARNINGS" | "INVALID";
  items: ServiceItemResult[];
  directSubtotal: DecimalString;
  totalMonthly: DecimalString;
  modules: ModuleResult[];
  warnings: Warning[];
  validationErrors: ValidationError[];
}

export interface ServiceReadjustmentOptions {
  indexName?: string;
  indexRate: DecimalString;
  baseDate?: string;
  applicationDate: string;
  retroactiveMonths?: number;
}

export interface ServiceAdjustmentItemResult {
  id: string;
  code: string;
  description: string;
  currentUnitCost: DecimalString;
  adjustedUnitCost: DecimalString;
  currentMonthly: DecimalString;
  adjustedMonthly: DecimalString;
  monthlyDifference: DecimalString;
}

export interface ServiceReadjustmentResult {
  indexName: string;
  indexRate: DecimalString;
  baseDate: string;
  applicationDate: string;
  monthsBetween: number;
  retroactiveMonths: number;
  currentMonthlyTotal: DecimalString;
  readjustedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
  annualDifference: DecimalString;
  items: ServiceAdjustmentItemResult[];
  readjustedInput: ServicePlanInput;
  readjustedResult: ServicePlanResult;
  warnings: Warning[];
}

export interface ServiceReequilibriumOptions {
  variation: DecimalString;
  cause?: string;
  justification?: string;
  retroactiveMonths?: number;
}

export interface ServiceReequilibriumResult {
  variation: DecimalString;
  cause: string;
  justification: string;
  retroactiveMonths: number;
  currentMonthlyTotal: DecimalString;
  revisedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  retroactiveDifference: DecimalString;
  annualDifference: DecimalString;
  items: ServiceAdjustmentItemResult[];
  revisedInput: ServicePlanInput;
  revisedResult: ServicePlanResult;
  warnings: Warning[];
}

export interface ServiceRenewalOptions {
  /** Meses adicionais à vigência original (o primeiro ano projetado é o "ano 2"). */
  extensionMonths?: number;
  indexName?: string;
  /** Índice anual aplicado a cada aniversário (0 = repete o valor mensal atual). */
  indexRate?: DecimalString;
}

export interface ServiceRenewalYearResult {
  year: number;
  months: number;
  monthlyTotal: DecimalString;
  annualTotal: DecimalString;
}

export interface ServiceRenewalResult {
  indexName: string;
  indexRate: DecimalString;
  extensionMonths: number;
  baseMonthlyTotal: DecimalString;
  years: ServiceRenewalYearResult[];
  extensionTotal: DecimalString;
  warnings: Warning[];
}

export type Money = DecimalInstance;