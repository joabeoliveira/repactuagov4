"use client";

import { useEffect, useMemo, useState } from "react";
import { calculate, calculateByCompetence, calculateLinkedAccount, calculateReadjustment, calculateReequilibrium, calculateRepactuation, Decimal, projectRenewal, simulateTaxTransition } from "../../dist/src/engine/index.js";
import type {
  CalculationInput,
  LinkedAccountResult,
  PostInput,
  ReadjustmentResult,
  ReequilibriumResult,
  RepactuationOptions,
  RepactuationResult,
  RenewalOptions,
  RenewalProjection,
  ReplacementInput,
  TaxProfile,
  TaxTransitionOptions,
} from "@/engine/types";
import { createDemoInput, parameterLabels } from "./demo-input";
import { InputsEditor } from "./inputs-editor";
import { AiFieldAssistance } from "./ai-field-assistance";
import { AuditPanel } from "./audit-panel";
import type { AuditNotes } from "./audit-panel";
import { rubricRateNotes } from "./module-rates";
import { createTaxProfileDrafts, simplesDasRate, updateCprbRate, updateProfileRate, updateSimplesDas } from "./tax-profiles";
import type { AvailableTaxProfileType } from "./tax-profiles";
import { describeCoverage, updatePostSchedule } from "./coverage";
import { CurrencyInput, formatCurrency } from "./currency-input";
import { AccessShell } from "./access-shell";
import type { AppArea } from "./access-shell";
import { ContractTools } from "./contract-tools";
import { ServicePlanPlanner } from "./service-plan-planner";
import { AnalyticsPanel } from "./analytics-panel";
import type { ReadjustmentDraft, RecompositionKind, ReequilibriumDraft, RepactuationDraft } from "./contract-tools";
import { PlanManager } from "./plan-manager";
import type { PlanSnapshot } from "./plan-snapshot";
import { CctLibraryPanel } from "./cct-library-panel";
import type { CctLibraryRecord } from "./cct-library-panel";
import { buildTemplateInput, PCFP_TEMPLATES } from "./template-catalog";
import { DashboardPanel, type DashboardNavigationArea } from "./dashboard-panel";
import { AIPlanBuilder } from "./ai-plan-builder";
import { applyPlanDraftPosts } from "./plan-draft-apply";
import { SpreadsheetView } from "./spreadsheet-view";
import { applyReadjustmentToInput, applyReequilibriumToInput, applyRepactuationToInput } from "./recomposition-apply";
import { createDefaultProcurementSettings, type ProcurementSettings } from "./procurement-mode";
import { ProcurementPanel, ProcurementSummary } from "./procurement-panel";
import { DEFAULT_ORG_SETTINGS, loadOrgSettings, type OrgSettings } from "./org-settings";
import { SettingsPanel } from "./settings-panel";
import { ContractManagementPanel } from "./contract-management-panel";
import { ProposalAnalysisPanel } from "./proposal-analysis-panel";

type ActiveStep = 1 | 2 | 3 | 4;
type BenefitReference = { source: string; date: string };
type PostTextField = "code" | "role" | "schedule" | "quantity" | "coverageFactor" | "salaryBase";
type AllowanceField = "insalubrityRate" | "insalubrityBase" | "dangerRate" | "nightRate" | "nightBase";
type BenefitField = "transportFare" | "transportTripsPerDay" | "foodAllowance" | "employeeCoparticipation";
type TaxRateField = "pis" | "cofins";
const decimalInputPattern = /^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/;

const moduleLabels: Record<string, string> = {
  M1: "Módulo 1 · Remuneração",
  "M2.1": "Submódulo 2.1 · 13º e férias",
  "M2.2": "Submódulo 2.2 · Encargos sociais",
  "M2.3": "Submódulo 2.3 · Benefícios",
  M3: "Módulo 3 · Rescisão",
  M4: "Módulo 4 · Reposição",
  M5: "Módulo 5 · Insumos",
  M6: "Módulo 6 · Custos indiretos, lucro e tributos",
};

const schedules = [
  ["40H_SEG_SEX", "40h · segunda a sexta"],
  ["44H_SEG_SEX", "44h · segunda a sexta"],
  ["44H_SEG_SAB", "44h · segunda a sábado"],
  ["12X36_DIURNO", "12x36 · diurno"],
  ["12X36_NOTURNO", "12x36 · noturno"],
  ["POSTO_24H", "Posto 24h"],
  ["PERSONALIZADA", "Personalizada"],
];

function toRate(percent: string): string {
  return new Decimal(percent.trim() || "0").div(100).toString();
}

function toPercentInput(rate: string): string {
  return new Decimal(rate).times(100).toFixed(2);
}

function toMoneyInput(value: string): string {
  return value.trim() || "0";
}

function toPositiveInteger(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function addMonthsIso(date: string, months: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "";
  parsed.setUTCMonth(parsed.getUTCMonth() + months);
  return parsed.toISOString().slice(0, 10);
}

function taxRate(profile: TaxProfile, field: TaxRateField): string {
  if (profile.type === "LUCRO_REAL") {
    return field === "pis" ? profile.effectivePis : profile.effectiveCofins;
  }
  if (profile.type === "LUCRO_PRESUMIDO") {
    return field === "pis" ? profile.pis : profile.cofins;
  }
  return "0";
}

function createPost(id: string, index: number): PostInput {
  return {
    id,
    code: `POST-${index + 1}`,
    role: "",
    quantity: "1",
    schedule: "44H_SEG_SAB",
    coverageFactor: "1",
    salaryBase: "0",
    allowances: {
      insalubrityRate: "0",
      dangerRate: "0",
      nightRate: "0",
    },
    benefits: {
      transportFare: "0",
      transportTripsPerDay: "2",
      foodAllowance: "0",
      employeeCoparticipation: "0",
    },
    replacement: {
      vacationSubstitute: false,
      intradaySubstitute: false,
    },
    inputs: [],
  };
}

export default function Home() {
  return <PlanilhaGovWorkspace initialArea="dashboard" />;
}

export function PlanilhaGovWorkspace({ initialArea = "dashboard" }: { initialArea?: AppArea }) {
  const [input, setInput] = useState<CalculationInput>(createDemoInput);
  const [taxProfileDrafts, setTaxProfileDrafts] = useState(createTaxProfileDrafts);
  const [taxFieldsVersion, setTaxFieldsVersion] = useState(0);
  const [manuallyAdjustedCoverage, setManuallyAdjustedCoverage] = useState<Set<string>>(new Set());
  const [activeStep, setActiveStep] = useState<ActiveStep>(1);
  const [activeArea, setActiveArea] = useState<AppArea>(initialArea);
  const [viewMode, setViewMode] = useState<"wizard" | "spreadsheet">("wizard");
  const [procurement, setProcurement] = useState<ProcurementSettings>(() => createDefaultProcurementSettings("LICITACAO"));
  const [orgSettings, setOrgSettings] = useState<OrgSettings>(DEFAULT_ORG_SETTINGS);
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  const [serviceTemplateId, setServiceTemplateId] = useState<string | null>(null);

  useEffect(() => {
    setOrgSettings(loadOrgSettings());
  }, []);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set(["M1"]));
  const [auditNotes, setAuditNotes] = useState<AuditNotes>({});
  const [benefitReferences, setBenefitReferences] = useState<Record<string, BenefitReference>>({});
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [cctRecords, setCctRecords] = useState<CctLibraryRecord[]>([]);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportError, setExportError] = useState("");
  const [taxTransitionOptions, setTaxTransitionOptions] = useState<TaxTransitionOptions>({
    enabled: false,
    targetRate: "0.063",
    includeInIssBase: false,
    creditableInputShare: "0",
    effectiveCreditRate: "0",
    hybridRegime: false,
    hybridRetainedTaxRate: "0",
  });
  const [renewalOptions, setRenewalOptions] = useState<RenewalOptions>({
    year: 2,
    zeroWorkedNotice: true,
    zeroWorkedNoticeReflexes: true,
    residualIndemnifiedNoticeFactor: "0.1",
    zeroAmortizableInputs: true,
  });
  const [repactuationDraft, setRepactuationDraft] = useState<RepactuationDraft>({
    enabled: false,
    retroactiveMonths: 0,
    inputIndex: "0",
    inputIndexByPost: {},
    newSalaryBaseByPost: {},
    newBenefitsByPost: {},
  });
  const [readjustmentDraft, setReadjustmentDraft] = useState<ReadjustmentDraft>({
    enabled: false,
    indexName: "IPCA",
    indexRate: "0",
    applicationDate: "",
    applyToLabor: false,
    retroactiveMonths: 0,
  });
  const [reequilibriumDraft, setReequilibriumDraft] = useState<ReequilibriumDraft>({
    enabled: false,
    laborVariation: "0",
    benefitsVariation: "0",
    inputsVariation: "0",
    retroactiveMonths: 0,
    cause: "FATO_IMPREVISIVEL",
    justification: "",
  });
  const result = useMemo(() => calculate(input), [input]);
  const renewalState = useMemo(() => {
    if (result.status === "INVALID") return { projection: undefined, error: undefined };
    try { return { projection: projectRenewal(input, renewalOptions, result), error: undefined }; }
    catch { return { projection: undefined, error: "Confira o ano projetado e o fator residual do aviso indenizado." }; }
  }, [input, result, renewalOptions]);
  const renewalProjection = renewalState.projection;
  const linkedAccountProjection: LinkedAccountResult | undefined = useMemo(
    () => result.status === "INVALID" ? undefined : calculateLinkedAccount(input, result),
    [input, result],
  );
  const repactuationState = useMemo(() => {
    if (!repactuationDraft.enabled || result.status === "INVALID") return { projection: undefined, options: undefined, error: undefined };
    try {
      const rate = (value: string | undefined) => new Decimal(value?.trim() || "0").div(100).toString();
      const nonEmptyRecord = (record: Record<string, string>) => Object.fromEntries(Object.entries(record).filter(([, value]) => value.trim() !== ""));
      const newBenefitsByPost = Object.fromEntries(Object.entries(repactuationDraft.newBenefitsByPost).flatMap(([postId, values]) => {
        const clean = Object.fromEntries(Object.entries(values).filter(([, value]) => value?.trim() !== ""));
        return Object.keys(clean).length ? [[postId, clean]] : [];
      }));
      const options: RepactuationOptions = {
        retroactiveMonths: repactuationDraft.retroactiveMonths,
        inputIndex: rate(repactuationDraft.inputIndex),
        inputIndexByPost: Object.fromEntries(Object.entries(nonEmptyRecord(repactuationDraft.inputIndexByPost)).map(([postId, value]) => [postId, rate(value)])),
        newSalaryBaseByPost: nonEmptyRecord(repactuationDraft.newSalaryBaseByPost),
        newBenefitsByPost,
      };
      return { projection: calculateRepactuation(input, options, result), options, error: undefined };
    } catch {
      return { projection: undefined, options: undefined, error: "Confira os valores de salário, benefícios, índices e meses retroativos." };
    }
  }, [input, result, repactuationDraft]);
  const defaultApplicationDate = addMonthsIso(input.referenceDate, 12);
  const readjustmentState = useMemo(() => {
    if (!readjustmentDraft.enabled || result.status === "INVALID") return { projection: undefined as ReadjustmentResult | undefined, error: undefined as string | undefined };
    try {
      const applicationDate = readjustmentDraft.applicationDate || defaultApplicationDate;
      const projection = calculateReadjustment(input, {
        indexName: readjustmentDraft.indexName,
        indexRate: new Decimal(readjustmentDraft.indexRate.trim() || "0").div(100).toString(),
        applicationDate,
        applyToLabor: readjustmentDraft.applyToLabor,
        retroactiveMonths: readjustmentDraft.retroactiveMonths,
      }, result);
      return { projection, error: undefined };
    } catch (reason) {
      const code = reason instanceof Error ? reason.message : "";
      const message = code.includes("INTERVAL_BELOW_12_MONTHS")
        ? "O reajuste exige interregno mínimo de 12 meses contados da data-base (art. 25, § 7º, da Lei nº 14.133/2021). Ajuste a competência da aplicação."
        : "Confira o índice acumulado e a competência da aplicação.";
      return { projection: undefined, error: message };
    }
  }, [input, result, readjustmentDraft, defaultApplicationDate]);
  const reequilibriumState = useMemo(() => {
    if (!reequilibriumDraft.enabled || result.status === "INVALID") return { projection: undefined as ReequilibriumResult | undefined, error: undefined as string | undefined };
    try {
      const rate = (value: string) => new Decimal(value.trim() || "0").div(100).toString();
      const projection = calculateReequilibrium(input, {
        variations: {
          labor: rate(reequilibriumDraft.laborVariation),
          benefits: rate(reequilibriumDraft.benefitsVariation),
          inputs: rate(reequilibriumDraft.inputsVariation),
        },
        retroactiveMonths: reequilibriumDraft.retroactiveMonths,
        cause: reequilibriumDraft.cause,
        justification: reequilibriumDraft.justification,
      }, result);
      return { projection, error: undefined };
    } catch {
      return { projection: undefined, error: "Confira as variações informadas (use percentuais; a variação não pode ser inferior a −100%)." };
    }
  }, [input, result, reequilibriumDraft]);
  const taxTransitionState = useMemo(() => {
    if (taxTransitionOptions.enabled !== true || result.status === "INVALID") return { projection: undefined, error: undefined };
    try {
      return { projection: simulateTaxTransition(input, { ...taxTransitionOptions, currentRegime: input.taxProfile.type }, result), error: undefined };
    } catch {
      return { projection: undefined, error: "Confira os percentuais tributários: a combinação informada não permite projetar este cenário." };
    }
  }, [input, result, taxTransitionOptions]);
  const taxTransitionProjection = taxTransitionState.projection;
  const competenceState = useMemo(() => {
    if (result.status === "INVALID") return { projection: undefined, error: undefined };
    try {
      return { projection: calculateByCompetence(input), error: undefined };
    } catch {
      return { projection: undefined, error: "Não foi possível calcular o preço mensal por competência com os parâmetros atuais." };
    }
  }, [input, result]);
  const contractResult = result.contracts[0];
  const monthlyTotal = contractResult?.totalMonthly ?? "0";
  const globalTotal = new Decimal(monthlyTotal).times(input.contract.durationMonths).toFixed(2);
  const modules = contractResult?.modules ?? [];
  const planSnapshot = useMemo<PlanSnapshot>(() => ({
    schemaVersion: 1,
    engineVersion: result.engineVersion,
    input,
    taxProfileDrafts,
    manuallyAdjustedCoverage: [...manuallyAdjustedCoverage],
    activeStep,
    expandedModules: [...expandedModules],
    auditNotes,
    benefitReferences,
    cctRecords,
    procurement,
  }), [result.engineVersion, input, taxProfileDrafts, manuallyAdjustedCoverage, activeStep, expandedModules, auditNotes, benefitReferences, cctRecords, procurement]);

  function updateContractText(field: "municipalityId", value: string) {
    setInput((current) => ({ ...current, contract: { ...current.contract, [field]: value } }));
  }

  function updateReferenceDate(value: string) {
    setInput((current) => ({ ...current, referenceDate: value }));
  }

  function updateDuration(value: string) {
    setInput((current) => ({
      ...current,
      contract: { ...current.contract, durationMonths: toPositiveInteger(value) },
    }));
  }

  function updateWorkingDays(value: string) {
    setInput((current) => ({
      ...current,
      contract: { ...current.contract, workingDaysPerMonth: toMoneyInput(value) },
    }));
  }

  function updateProfileType(value: AvailableTaxProfileType) {
    setInput((current) => ({
      ...current,
      taxProfile: taxProfileDrafts[value] ?? createTaxProfileDrafts()[value],
    }));
  }

  function updateTaxRate(field: TaxRateField, value: string) {
    const type = input.taxProfile.type;
    if (type !== "LUCRO_REAL" && type !== "LUCRO_PRESUMIDO") return;
    const profile = updateProfileRate(taxProfileDrafts[type], field, toRate(value));
    setTaxProfileDrafts((current) => ({ ...current, [type]: profile }));
    setInput((current) => ({ ...current, taxProfile: profile }));
  }

  function updateSimplesDasRate(value: string) {
    const profile = updateSimplesDas(input.taxProfile, toRate(value));
    setTaxProfileDrafts((current) => ({ ...current, SIMPLES_ANEXO_IV: profile }));
    setInput((current) => ({ ...current, taxProfile: profile }));
  }

  function updateCprbField(field: "cprb" | "reoneration", value: string) {
    const profile = updateCprbRate(input.taxProfile, field, toRate(value));
    setTaxProfileDrafts((current) => ({ ...current, DESONERADO_CPRB: profile }));
    setInput((current) => ({ ...current, taxProfile: profile }));
  }

  function updateParameter(code: string, value: string, isFactor: boolean) {
    const parameterValue = isFactor ? toMoneyInput(value) : toRate(value);
    setInput((current) => ({
      ...current,
      contract: code === "ISS" ? { ...current.contract, issRate: parameterValue } : current.contract,
      parameters: current.parameters.map((parameter) =>
        parameter.code === code ? { ...parameter, value: parameterValue, status: "DRAFT" } : parameter,
      ),
    }));
  }

  function updatePostField(index: number, field: PostTextField, value: string) {
    const postId = input.posts[index]?.id;
    if (field === "coverageFactor" && postId) {
      setManuallyAdjustedCoverage((current) => new Set(current).add(postId));
    }
    setInput((current) => ({
      ...current,
      posts: current.posts.map((post, postIndex) =>
        postIndex === index
          ? field === "schedule"
            ? updatePostSchedule(post, value, manuallyAdjustedCoverage.has(post.id))
            : { ...post, [field]: field === "quantity" || field === "coverageFactor" || field === "salaryBase" ? toMoneyInput(value) : value }
          : post,
      ),
    }));
  }

  function updateAllowance(index: number, field: AllowanceField, value: string, isRate: boolean) {
    const normalized = isRate ? toRate(value) : toMoneyInput(value);
    setInput((current) => ({
      ...current,
      posts: current.posts.map((post, postIndex) =>
        postIndex === index
          ? { ...post, allowances: { ...post.allowances, [field]: normalized } }
          : post,
      ),
    }));
  }

  function updateBenefit(index: number, field: BenefitField, value: string) {
    const normalized = toMoneyInput(value);
    setInput((current) => ({
      ...current,
      posts: current.posts.map((post, postIndex) =>
        postIndex === index
          ? { ...post, benefits: { ...post.benefits, [field]: normalized } }
          : post,
      ),
    }));
  }

  function updateReplacement(index: number, field: keyof ReplacementInput, value: boolean) {
    setInput((current) => ({
      ...current,
      posts: current.posts.map((post, postIndex) =>
        postIndex === index
          ? { ...post, replacement: { ...post.replacement, [field]: value } }
          : post,
      ),
    }));
  }

  function addPost() {
    setInput((current) => ({
      ...current,
      posts: [...current.posts, createPost(`post-${Date.now()}`, current.posts.length)],
    }));
    setActiveStep(2);
  }

  function duplicatePost(index: number) {
    const sourceId = input.posts[index]?.id;
    if (!sourceId) return;
    const duplicateId = `post-${Date.now()}`;
    if (manuallyAdjustedCoverage.has(sourceId)) {
      setManuallyAdjustedCoverage((current) => new Set(current).add(duplicateId));
    }
    setInput((current) => {
      const source = current.posts[index];
      if (!source) return current;
      const duplicate: PostInput = {
        ...source,
        id: duplicateId,
        code: `${source.code}-CÓPIA`,
        allowances: { ...source.allowances },
        benefits: { ...source.benefits },
        replacement: { ...source.replacement },
        inputs: source.inputs?.map((item) => ({ ...item })),
      };
      return { ...current, posts: [...current.posts, duplicate] };
    });
    setActiveStep(2);
  }

  function removePost(index: number) {
    if (!window.confirm("Remover este posto? Seus dados e insumos vinculados serão perdidos; ele também será retirado dos rateios globais.")) return;
    const removedId = input.posts[index]?.id;
    if (removedId) {
      setManuallyAdjustedCoverage((current) => {
        const next = new Set(current);
        next.delete(removedId);
        return next;
      });
      if (input.posts.length > 1) {
        setBenefitReferences((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${removedId}:`))));
      }
    }
    setInput((current) => {
      if (current.posts.length <= 1) return current;
      const removedId = current.posts[index]?.id;
      return {
        ...current,
        posts: current.posts.filter((_, postIndex) => postIndex !== index),
        globalInputs: current.globalInputs
          .filter((item) => item.allocation === "GLOBAL" || !item.postId || item.postId !== removedId)
          .map((item) => ({ ...item, eligiblePostIds: item.eligiblePostIds?.filter((id) => id !== removedId) })),
      };
    });
  }

  function applyTemplate(templateId: string) {
    const template = PCFP_TEMPLATES.find((item) => item.id === templateId);
    if (!template || template.status !== "DISPONIVEL" || template.regime !== "DEMO") return;
    const hasChanges = JSON.stringify(input) !== JSON.stringify(createDemoInput()) ||
      selectedPlanId !== null || cctRecords.length > 0 || Object.keys(auditNotes).length > 0 ||
      Object.keys(benefitReferences).length > 0 || manuallyAdjustedCoverage.size > 0;
    if (hasChanges && !window.confirm(`Aplicar “${template.title}” substituirá os postos, insumos e alterações desta sessão. Deseja continuar?`)) return;
    const nextInput = buildTemplateInput(templateId);
    setInput(nextInput);
    setTaxProfileDrafts(createTaxProfileDrafts());
    setTaxFieldsVersion((current) => current + 1);
    setManuallyAdjustedCoverage(new Set());
    setAuditNotes({});
    setBenefitReferences({});
    setCctRecords([]);
    setSelectedPlanId(null);
    setActiveStep(1);
    setActiveArea("pcfp");
    setExpandedModules(new Set(["M1"]));
    setTaxTransitionOptions({ enabled: false, targetRate: "0.063", includeInIssBase: false, creditableInputShare: "0", effectiveCreditRate: "0", hybridRegime: false, hybridRetainedTaxRate: "0" });
    setRepactuationDraft({ enabled: false, retroactiveMonths: 0, inputIndex: "0", inputIndexByPost: {}, newSalaryBaseByPost: {}, newBenefitsByPost: {} });
    setReadjustmentDraft({ enabled: false, indexName: "IPCA", indexRate: "0", applicationDate: "", applyToLabor: false, retroactiveMonths: 0 });
    setReequilibriumDraft({ enabled: false, laborVariation: "0", benefitsVariation: "0", inputsVariation: "0", retroactiveMonths: 0, cause: "FATO_IMPREVISIVEL", justification: "" });
    setRenewalOptions({ year: 2, zeroWorkedNotice: true, zeroWorkedNoticeReflexes: true, residualIndemnifiedNoticeFactor: "0.1", zeroAmortizableInputs: true });
  }

  function loadPlan(snapshot: PlanSnapshot) {
    setInput(snapshot.input);
    setTaxProfileDrafts({ ...createTaxProfileDrafts(), ...snapshot.taxProfileDrafts });
    setManuallyAdjustedCoverage(new Set(snapshot.manuallyAdjustedCoverage));
    setActiveStep(snapshot.activeStep);
    setExpandedModules(new Set(snapshot.expandedModules));
    setAuditNotes(snapshot.auditNotes);
    setBenefitReferences(snapshot.benefitReferences);
    setCctRecords(snapshot.cctRecords);
    setProcurement(snapshot.procurement ?? createDefaultProcurementSettings("LICITACAO"));
    setAiNotes([]);
    setTaxTransitionOptions({ enabled: false, targetRate: "0.063", includeInIssBase: false, creditableInputShare: "0", effectiveCreditRate: "0", hybridRegime: false, hybridRetainedTaxRate: "0" });
    setRepactuationDraft({ enabled: false, retroactiveMonths: 0, inputIndex: "0", inputIndexByPost: {}, newSalaryBaseByPost: {}, newBenefitsByPost: {} });
    setRenewalOptions({ year: 2, zeroWorkedNotice: true, zeroWorkedNoticeReflexes: true, residualIndemnifiedNoticeFactor: "0.1", zeroAmortizableInputs: true });
    setActiveArea("pcfp");
    setTaxFieldsVersion((current) => current + 1);
  }

  function handleNavigate(area: AppArea | DashboardNavigationArea) {
    if (area === "dispensa") {
      setProcurement((current) => ({ ...current, mode: "DISPENSA" }));
      setActiveArea("pcfp");
      setActiveStep(1);
      return;
    }
    if (area === "srp") {
      setProcurement((current) => ({ ...current, mode: "SRP" }));
      setActiveArea("pcfp");
      setActiveStep(1);
      return;
    }
    if (area === "pcfp") {
      setProcurement((current) => ({ ...current, mode: "LICITACAO" }));
    }
    setActiveArea(area);
  }

  function handleStartBlank() {
    const hasChanges = JSON.stringify(input) !== JSON.stringify(createDemoInput()) ||
      selectedPlanId !== null || cctRecords.length > 0 || Object.keys(auditNotes).length > 0 ||
      Object.keys(benefitReferences).length > 0 || manuallyAdjustedCoverage.size > 0;
    if (hasChanges && !window.confirm("Iniciar uma planilha em branco substituirá os postos e alterações desta sessão. Deseja continuar?")) return;
    setInput(createDemoInput());
    setTaxProfileDrafts(createTaxProfileDrafts());
    setTaxFieldsVersion((current) => current + 1);
    setManuallyAdjustedCoverage(new Set());
    setAuditNotes({});
    setBenefitReferences({});
    setCctRecords([]);
    setAiNotes([]);
    setSelectedPlanId(null);
    setActiveStep(1);
    setViewMode("wizard");
    setActiveArea("pcfp");
  }

  function handleApplyRecomposition(kind: RecompositionKind) {
    if (kind === "repactuation" && repactuationState.options) {
      const options = repactuationState.options;
      setInput((current) => applyRepactuationToInput(current, options));
      setRepactuationDraft({ enabled: false, retroactiveMonths: 0, inputIndex: "0", inputIndexByPost: {}, newSalaryBaseByPost: {}, newBenefitsByPost: {} });
      setActiveArea("pcfp");
      return;
    }
    if (kind === "readjustment" && readjustmentState.projection) {
      const applicationDate = readjustmentDraft.applicationDate || defaultApplicationDate;
      const indexRate = new Decimal(readjustmentDraft.indexRate.trim() || "0").div(100).toString();
      setInput((current) => applyReadjustmentToInput(current, {
        indexName: readjustmentDraft.indexName,
        indexRate,
        applicationDate,
        applyToLabor: readjustmentDraft.applyToLabor,
        retroactiveMonths: readjustmentDraft.retroactiveMonths,
      }));
      setReadjustmentDraft({ enabled: false, indexName: "IPCA", indexRate: "0", applicationDate: "", applyToLabor: false, retroactiveMonths: 0 });
      setActiveArea("pcfp");
      return;
    }
    if (kind === "reequilibrium" && reequilibriumState.projection) {
      const rate = (value: string) => new Decimal(value.trim() || "0").div(100).toString();
      setInput((current) => applyReequilibriumToInput(current, {
        variations: {
          labor: rate(reequilibriumDraft.laborVariation),
          benefits: rate(reequilibriumDraft.benefitsVariation),
          inputs: rate(reequilibriumDraft.inputsVariation),
        },
        retroactiveMonths: reequilibriumDraft.retroactiveMonths,
        cause: reequilibriumDraft.cause,
        justification: reequilibriumDraft.justification,
      }));
      setReequilibriumDraft({ enabled: false, laborVariation: "0", benefitsVariation: "0", inputsVariation: "0", retroactiveMonths: 0, cause: "FATO_IMPREVISIVEL", justification: "" });
      setActiveArea("pcfp");
    }
  }

  function setModuleExpanded(code: string, expanded: boolean) {
    setExpandedModules((current) => {
      const next = new Set(current);
      if (expanded) next.add(code);
      else next.delete(code);
      return next;
    });
  }

  async function exportXlsx(format: "xlsx" | "pdf" = "xlsx") {
    const formatLabel = format === "pdf" ? "PDF" : "Excel";
    setExportingXlsx(true);
    setExportError("");
    try {
      const response = await fetch(`/api/export/${format}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          snapshot: planSnapshot,
          adjustments: {
            ...(renewalProjection ? { renewal: renewalOptions } : {}),
            ...(repactuationState.options ? { repactuation: repactuationState.options } : {}),
            ...(readjustmentDraft.enabled && readjustmentState.projection ? {
              readjustment: {
                indexName: readjustmentDraft.indexName,
                indexRate: new Decimal(readjustmentDraft.indexRate.trim() || "0").div(100).toString(),
                applicationDate: readjustmentDraft.applicationDate || defaultApplicationDate,
                applyToLabor: readjustmentDraft.applyToLabor,
                retroactiveMonths: readjustmentDraft.retroactiveMonths,
              },
            } : {}),
            ...(reequilibriumDraft.enabled && reequilibriumState.projection ? {
              reequilibrium: {
                variations: {
                  labor: new Decimal(reequilibriumDraft.laborVariation.trim() || "0").div(100).toString(),
                  benefits: new Decimal(reequilibriumDraft.benefitsVariation.trim() || "0").div(100).toString(),
                  inputs: new Decimal(reequilibriumDraft.inputsVariation.trim() || "0").div(100).toString(),
                },
                retroactiveMonths: reequilibriumDraft.retroactiveMonths,
                cause: reequilibriumDraft.cause,
                justification: reequilibriumDraft.justification,
              },
            } : {}),
            ...(taxTransitionOptions.enabled && taxTransitionProjection ? {
              taxTransition: { ...taxTransitionOptions, currentRegime: input.taxProfile.type },
            } : {}),
            ...((orgSettings.organizationName.trim() || orgSettings.uasg.trim()) ? {
              orgHeader: {
                organizationName: orgSettings.organizationName.trim() || undefined,
                uasg: orgSettings.uasg.trim() || undefined,
              },
            } : {}),
          },
        }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : `Não foi possível gerar o ${formatLabel}.`;
        throw new Error(message);
      }
      const file = await response.blob();
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `planilhagov-demo-${input.referenceDate}.${format === "pdf" ? "pdf" : "xlsx"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : `Não foi possível gerar o ${formatLabel}.`);
    } finally {
      setExportingXlsx(false);
    }
  }

  function expandAll(expanded: boolean) {
    setExpandedModules(expanded ? new Set(modules.map((module) => module.code)) : new Set());
  }

  const shellActiveArea: AppArea =
    activeArea === "pcfp" && procurement.mode === "DISPENSA"
      ? "dispensa"
      : activeArea === "pcfp" && procurement.mode === "SRP"
        ? "srp"
        : activeArea;

  const draftSummary = useMemo(() => ({
    title: input.posts.map((post) => post.role).filter(Boolean).slice(0, 2).join(" + ") || "Planilha em edição",
    postCount: input.posts.reduce((total, post) => total + (Number(post.quantity) || 0), 0),
    monthlyTotal: contractResult?.totalMonthly ?? "0.00",
  }), [input.posts, contractResult?.totalMonthly]);

  return (
    <AccessShell activeArea={shellActiveArea} onNavigate={handleNavigate}>
      {activeArea === "dashboard" ? (
        <DashboardPanel
          templates={PCFP_TEMPLATES}
          draftSummary={draftSummary}
          onOpenTemplate={(templateId) => {
            const tpl = PCFP_TEMPLATES.find((item) => item.id === templateId);
            if (tpl?.regime === "SEM_DEMO") {
              setServiceTemplateId(templateId);
              setActiveArea("service-plan");
            } else {
              applyTemplate(templateId);
            }
          }}
          onStartBlank={handleStartBlank}
          onStartWithAi={() => setActiveArea("ai-builder")}
          onNavigate={handleNavigate}
          formatCurrency={formatCurrency}
        />
      ) : activeArea === "ai-builder" ? (
        <main className="app-shell">
          <section className="intro">
            <p className="eyebrow">PLANEJAMENTO COM INTELIGÊNCIA ARTIFICIAL</p>
            <h1>Montar planilha de custos com IA</h1>
            <p>
              Descreva a contratação em linguagem natural para gerar uma estrutura inicial de postos, jornadas, benefícios e insumos.
            </p>
          </section>

          <div className="notice" role="note">
            <span className="notice-icon" aria-hidden="true">i</span>
            <p>
              <strong>Estimativa orientativa por IA.</strong> Os salários, adicionais e preços propostos são referências iniciais
              não homologadas. Confira a CCT vigente e realize pesquisa de preços antes de utilizar os valores.
            </p>
          </div>

          <AIPlanBuilder
            referenceDate={input.referenceDate}
            municipality={input.contract.municipalityId}
            currentPostCount={input.posts.length}
            onApply={(posts, mode, notes) => {
              setInput((current) => ({
                ...current,
                posts: applyPlanDraftPosts(current.posts, posts, mode),
              }));
              setAiNotes(notes);
              setViewMode("spreadsheet");
              setActiveArea("pcfp");
            }}
          />
        </main>
      ) : activeArea === "service-plan" ? (
        <ServicePlanPlanner initialTemplateId={serviceTemplateId} />
      ) : activeArea === "analytics" ? (
        <AnalyticsPanel input={input} result={result} />
      ) : activeArea === "proposal-analysis" ? (
        <ProposalAnalysisPanel
          input={input}
          result={result}
          organizationName={orgSettings.organizationName || undefined}
          formatCurrency={formatCurrency}
        />
      ) : activeArea === "amendments" || activeArea === "measurement" ? (
        <ContractManagementPanel
          area={activeArea}
          input={input}
          result={result}
          formatCurrency={formatCurrency}
          onApplyAmendment={(nextInput) => {
            setInput(nextInput);
            setActiveArea("pcfp");
          }}
        />
      ) : activeArea === "settings" ? (
        <SettingsPanel
          settings={orgSettings}
          onChange={setOrgSettings}
          onApplyToPlan={(next) => {
            const issRate = toRate(next.defaultIssPercent);
            setInput((current) => ({
              ...current,
              contract: {
                ...current.contract,
                municipalityId: next.defaultMunicipality.trim() || current.contract.municipalityId,
                durationMonths: next.defaultDurationMonths || current.contract.durationMonths,
                issRate,
              },
              parameters: current.parameters.map((parameter) =>
                parameter.code === "ISS" ? { ...parameter, value: issRate, status: "DRAFT" } : parameter,
              ),
            }));
          }}
        />
      ) : activeArea !== "pcfp" && activeArea !== "dispensa" && activeArea !== "srp" ? (
        <ContractTools
          area={activeArea}
          input={input}
          result={result}
          taxOptions={taxTransitionOptions}
          taxProjection={taxTransitionProjection}
          taxError={taxTransitionState.error}
          competenceProjection={competenceState.projection}
          competenceError={competenceState.error}
          onTaxOptionsChange={(patch) => setTaxTransitionOptions((current) => ({ ...current, ...patch }))}
          renewalOptions={renewalOptions}
          renewalProjection={renewalProjection}
          renewalError={renewalState.error}
          onRenewalOptionsChange={(patch) => setRenewalOptions((current) => ({ ...current, ...patch }))}
          linkedAccount={linkedAccountProjection}
          repactuationDraft={repactuationDraft}
          repactuationProjection={repactuationState.projection}
          repactuationError={repactuationState.error}
          onRepactuationChange={(patch) => setRepactuationDraft((current) => ({ ...current, ...patch }))}
          readjustmentDraft={readjustmentDraft}
          readjustmentProjection={readjustmentState.projection}
          readjustmentError={readjustmentState.error}
          onReadjustmentChange={(patch) => setReadjustmentDraft((current) => ({ ...current, ...patch }))}
          reequilibriumDraft={reequilibriumDraft}
          reequilibriumProjection={reequilibriumState.projection}
          reequilibriumError={reequilibriumState.error}
          onReequilibriumChange={(patch) => setReequilibriumDraft((current) => ({ ...current, ...patch }))}
          defaultApplicationDate={defaultApplicationDate}
          onExport={(format) => void exportXlsx(format)}
          exporting={exportingXlsx}
          exportError={exportError}
          onApplyToBase={handleApplyRecomposition}
          formatCurrency={formatCurrency}
        />
      ) : (
      <main className="app-shell">

      <section className="intro">
        <div className="intro-header-row">
          <div>
            <p className="eyebrow">PLANEJAMENTO DA CONTRATAÇÃO</p>
            <h1>Planilha de custos e formação de preços</h1>
            <p>Monte um cenário DEMO e acompanhe a memória de cálculo. O rascunho fica nesta sessão até você salvar explicitamente uma versão na sua conta.</p>
          </div>
          <div className="view-mode-switcher" role="group" aria-label="Modo de visualização da planilha">
            <button
              type="button"
              className={`view-mode-button ${viewMode === "wizard" ? "view-mode-active" : ""}`}
              aria-pressed={viewMode === "wizard"}
              onClick={() => setViewMode("wizard")}
            >
              Assistente (4 passos)
            </button>
            <button
              type="button"
              className={`view-mode-button ${viewMode === "spreadsheet" ? "view-mode-active" : ""}`}
              aria-pressed={viewMode === "spreadsheet"}
              onClick={() => setViewMode("spreadsheet")}
            >
              Planilha (estilo Excel)
            </button>
          </div>
        </div>
      </section>

      {aiNotes.length > 0 && (
        <div className="notice" role="note">
          <span className="notice-icon" aria-hidden="true">i</span>
          <div className="ai-notes-banner">
            <strong>Premissas aplicadas da proposta de IA (confira antes de usar):</strong>
            <ul>{aiNotes.map((note, idx) => <li key={idx}>{note}</li>)}</ul>
          </div>
        </div>
      )}

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">i</span>
        <p>
          <strong>Ambiente demonstrativo.</strong> Este sistema é uma ferramenta de apoio e não substitui análise técnica ou jurídica.
          Os parâmetros de partida não estão homologados; revise-os antes de interpretar qualquer resultado.
        </p>
      </div>

      <PlanManager
        snapshot={planSnapshot}
        selectedPlanId={selectedPlanId}
        onSelectedPlanChange={setSelectedPlanId}
        onLoad={loadPlan}
      />

      {viewMode === "spreadsheet" ? (
        <section className="spreadsheet-mode-section">
          <SpreadsheetView
            input={input}
            result={result}
            onChange={setInput}
            formatCurrency={formatCurrency}
            manuallyAdjustedCoverage={manuallyAdjustedCoverage}
            onCoverageManuallyAdjusted={(postId) => setManuallyAdjustedCoverage((current) => new Set(current).add(postId))}
          />
          <div className="panel spreadsheet-actions-panel">
            <button className="button button-secondary" type="button" onClick={() => setViewMode("wizard")}>
              Configurar parâmetros e insumos no assistente
            </button>
            <div className="spreadsheet-export-actions">
              <button className="button button-primary" type="button" onClick={() => void exportXlsx()} disabled={exportingXlsx || result.status === "INVALID"}>
                {exportingXlsx ? "Gerando…" : "Baixar Excel"}
              </button>
              <button className="button button-secondary" type="button" onClick={() => void exportXlsx("pdf")} disabled={exportingXlsx || result.status === "INVALID"}>
                Baixar PDF
              </button>
            </div>
          </div>
        </section>
      ) : (
      <>
      <nav className="stepper" aria-label="Etapas da planilha">
        <StepButton number={1} label="Escopo e parâmetros" activeStep={activeStep} onClick={() => setActiveStep(1)} />
        <span className="step-connector" aria-hidden="true" />
        <StepButton number={2} label="Postos de trabalho" activeStep={activeStep} onClick={() => setActiveStep(2)} />
        <span className="step-connector" aria-hidden="true" />
        <StepButton number={3} label="Insumos" activeStep={activeStep} onClick={() => setActiveStep(3)} />
        <span className="step-connector" aria-hidden="true" />
        <StepButton number={4} label="Auditoria orientativa" activeStep={activeStep} onClick={() => setActiveStep(4)} />
      </nav>

      <div className="workspace">
        <section className="form-column" aria-live="polite">
          {activeStep === 1 ? (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">PASSO 1 DE 4</p>
                  <h2>Escopo e parâmetros gerais</h2>
                </div>
                <span className="draft-tag">DEMO · não homologado</span>
              </div>

              <details className="parameter-editor template-library">
                <summary>
                  <span>
                    <strong>Modelos de PCFP</strong>
                    <small>6 estruturas DEMO · valores editáveis e não homologados</small>
                  </span>
                  <span className="summary-action">Escolher modelo</span>
                </summary>
                <div className="template-catalog">
                  <p className="field-note">As estruturas seguem a organização geral do <a href="https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-no-5-de-26-de-maio-de-2017-atualizada" target="_blank" rel="noreferrer">Anexo VII-D da IN SEGES nº 5/2017</a>. Cargos e kits são pontos de partida demonstrativos. Salários, benefícios, adicionais e preços começam zerados; complete e confira as fontes atuais antes de calcular.</p>
                  <div className="template-grid">
                    {PCFP_TEMPLATES.map((template) => (
                      <article className="template-option" key={template.id}>
                        <div className="template-option-heading">
                          <div>
                            <h3>{template.title}</h3>
                            <span className={template.status === "DISPONIVEL" ? "audit-badge audit-info" : "audit-badge audit-attention"}>
                              {template.status === "DISPONIVEL" ? (template.regime === "SEM_DEMO" ? "Sem DEMO" : "Com DEMO") : "Em desenvolvimento"}
                            </span>
                          </div>
                        </div>
                        <p>{template.description}</p>
                        {template.regime === "SEM_DEMO" && template.status === "DISPONIVEL" ? (
                          <button className="button button-quiet" type="button" onClick={() => { setServiceTemplateId(template.id); setActiveArea("service-plan"); }}>Abrir planilha Sem DEMO</button>
                        ) : template.status === "DISPONIVEL" ? (
                          <button className="button button-quiet" type="button" onClick={() => applyTemplate(template.id)}>Aplicar estrutura</button>
                        ) : <button className="button button-quiet" type="button" disabled>Em desenvolvimento</button>}
                      </article>
                    ))}
                  </div>
                  <p className="field-note">A seleção substitui os postos e insumos atuais após confirmação. Nenhum valor de CCT, salário ou pesquisa de mercado é importado.</p>
                </div>
              </details>

              <fieldset className="form-section">
                <legend>Dados do contrato</legend>
                <div className="form-grid">
                  <Field label="Data do orçamento estimado" id="reference-date" hint="Usada como referência temporal do cálculo.">
                    <input id="reference-date" aria-describedby="reference-date-hint" type="date" value={input.referenceDate} onChange={(event) => updateReferenceDate(event.target.value)} />
                  </Field>
                  <Field label="Município (código)" id="municipality-id" hint="Identificador informado pelo usuário; não consulta catálogo municipal.">
                    <input id="municipality-id" aria-describedby="municipality-id-hint" value={input.contract.municipalityId} placeholder="Ex.: BR-TESTE" onChange={(event) => updateContractText("municipalityId", event.target.value)} />
                  </Field>
                  <Field label="Vigência (meses)" id="duration-months">
                    <input id="duration-months" type="number" min="1" step="1" value={input.contract.durationMonths} onChange={(event) => updateDuration(event.target.value)} />
                  </Field>
                  <Field label="Dias trabalhados no mês" id="working-days">
                    <input id="working-days" type="number" min="0" step="0.1" value={input.contract.workingDaysPerMonth} onChange={(event) => updateWorkingDays(event.target.value)} />
                  </Field>
                </div>
              </fieldset>

              <ProcurementPanel
                settings={procurement}
                onChange={setProcurement}
                input={input}
                result={result}
                formatCurrency={formatCurrency}
              />

              <fieldset className="form-section">
                <legend>Regime e perfil tributário</legend>
                <div className="choice-row">
                  <label className="choice-card selected">
                    <input type="radio" name="regime" value="DEMO" checked readOnly />
                    <span><strong>Com DEMO</strong><small>Motor implementado para este cenário.</small></span>
                  </label>
                  <label className="choice-card">
                    <input type="radio" name="regime" value="SEM_DEMO" checked={false} onChange={() => setActiveArea("service-plan")} />
                    <span><strong>Sem DEMO</strong><small>Itens de serviço com BDI — abre a planilha Sem DEMO.</small></span>
                  </label>
                </div>
                <div className="form-grid tax-fields">
                  <Field label="Perfil tributário" id="tax-profile">
                    <select
                      id="tax-profile"
                      value={input.taxProfile.type}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value === "LUCRO_REAL" || value === "LUCRO_PRESUMIDO" || value === "SIMPLES_ANEXO_IV" || value === "DESONERADO_CPRB") updateProfileType(value);
                      }}
                    >
                      <option value="LUCRO_PRESUMIDO">Lucro presumido</option>
                      <option value="LUCRO_REAL">Lucro real</option>
                      <option value="SIMPLES_ANEXO_IV">Simples Nacional · Anexo IV</option>
                      <option value="DESONERADO_CPRB">Desonerado · CPRB</option>
                    </select>
                  </Field>
                  {input.taxProfile.type === "SIMPLES_ANEXO_IV" ? (
                    <TaxPercentField key={`simples-${taxFieldsVersion}`} label="DAS (%)" id="tax-das" value={toPercentInput(simplesDasRate(input.taxProfile))} onChange={updateSimplesDasRate} />
                  ) : input.taxProfile.type === "DESONERADO_CPRB" ? (
                    <>
                      <TaxPercentField key={`cprb-${taxFieldsVersion}`} label="CPRB (%)" id="tax-cprb" value={toPercentInput(input.taxProfile.cprb)} onChange={(value) => updateCprbField("cprb", value)} />
                      <TaxPercentField key={`reoneration-${taxFieldsVersion}`} label="Reoneração da folha · INSS (%)" id="tax-reoneration" value={toPercentInput(input.taxProfile.reoneration)} onChange={(value) => updateCprbField("reoneration", value)} />
                    </>
                  ) : (
                    <>
                      <TaxPercentField key={`${input.taxProfile.type}-${taxFieldsVersion}-pis`} label="PIS" id="tax-pis" value={toPercentInput(taxRate(input.taxProfile, "pis"))} onChange={(value) => updateTaxRate("pis", value)} />
                      <TaxPercentField key={`${input.taxProfile.type}-${taxFieldsVersion}-cofins`} label="COFINS" id="tax-cofins" value={toPercentInput(taxRate(input.taxProfile, "cofins"))} onChange={(value) => updateTaxRate("cofins", value)} />
                    </>
                  )}
                </div>
                <p className="field-note">
                  {input.taxProfile.type === "LUCRO_REAL"
                    ? "Referência nominal sem desconto de créditos. Informe as alíquotas efetivas aplicáveis ao cenário."
                    : input.taxProfile.type === "SIMPLES_ANEXO_IV"
                      ? "Simples Nacional (Anexo IV): terceiros zerados e INSS patronal/RAT mantidos; o DAS informado entra no Módulo 6 junto com o ISS. Confira a alíquota efetiva e as parcelas aplicáveis."
                      : input.taxProfile.type === "DESONERADO_CPRB"
                        ? "Desoneração da folha: o INSS patronal é substituído pela CPRB; a reoneração indica a parcela de INSS que voltou a incidir. Confira alíquotas e vigência."
                        : "Valores de referência do regime cumulativo; confira sua aplicação ao cenário."}
                  {" "}As alíquotas são demonstrativas e não homologadas.
                </p>
              </fieldset>

              <details className="parameter-editor">
                <summary>
                  <span>
                    <strong>Parâmetros de cálculo</strong>
                    <small>{input.parameters.length} valores demonstrativos · todos em rascunho</small>
                  </span>
                  <span className="summary-action">Editar parâmetros</span>
                </summary>
                <div className="parameter-grid">
                  {input.parameters.map((parameter) => {
                    const isFactor = parameter.code === "FAP";
                    return (
                      <Field
                        key={parameter.id}
                        label={parameterLabels[parameter.code] ?? parameter.code}
                        id={`parameter-${parameter.code}`}
                        aria-describedby={`parameter-${parameter.code}-hint`}
                        hint={isFactor ? "Multiplicador; ex.: 1,00." : "Percentual ilustrativo. Edite e homologue antes do uso."}
                      >
                        <div className="input-suffix">
                          <input
                            id={`parameter-${parameter.code}`}
                            type="number"
                            min="0"
                            step={isFactor ? "0.01" : "0.01"}
                            value={isFactor ? parameter.value : toPercentInput(parameter.value)}
                            onChange={(event) => updateParameter(parameter.code, event.target.value, isFactor)}
                          />
                          <span>{isFactor ? "x" : "%"}</span>
                        </div>
                      </Field>
                    );
                  })}
                </div>
                <p className="field-note">Editar um valor não o homologa. A validação normativa permanece pendente.</p>
              </details>

              <details className="parameter-editor cct-library-disclosure">
                <summary>
                  <span>
                    <strong>Biblioteca de CCTs</strong>
                    <small>{cctRecords.length} referência(s) nesta planilha · não homologadas</small>
                  </span>
                  <span className="summary-action">Consultar / cadastrar</span>
                </summary>
                <CctLibraryPanel
                  records={cctRecords}
                  onChange={setCctRecords}
                  onApplyCctValues={({ salaryBase, foodAllowance }) => {
                    setInput((current) => ({
                      ...current,
                      posts: current.posts.map((post) => ({
                        ...post,
                        salaryBase: salaryBase && Number(salaryBase) > 0 ? salaryBase : post.salaryBase,
                        benefits: {
                          ...post.benefits,
                          foodAllowance: foodAllowance && Number(foodAllowance) > 0 ? foodAllowance : post.benefits.foodAllowance,
                        },
                      })),
                    }));
                  }}
                />
              </details>

              <div className="panel-actions">
                <span className="autosave-note">O rascunho não é salvo automaticamente. Use Planilhas salvas para guardar uma versão na sua conta.</span>
                <button className="button button-primary" type="button" onClick={() => setActiveStep(2)}>
                  Continuar para postos <span aria-hidden="true">→</span>
                </button>
              </div>
            </section>
          ) : activeStep === 2 ? (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">PASSO 2 DE 4</p>
                  <h2>Postos de trabalho</h2>
                </div>
                <button className="button button-primary" type="button" onClick={addPost}>
                  <span aria-hidden="true">＋</span> Adicionar posto
                </button>
              </div>
              <p className="section-lead">Informe os dados de cada grupo de postos. A escala sugere quantas pessoas atendem cada posto; você pode ajustar essa quantidade.</p>

              <div className="posts-list">
                {input.posts.map((post, index) => (
                  <article className="post-card" key={post.id}>
                    <div className="post-card-heading">
                      <div className="post-number">{String(index + 1).padStart(2, "0")}</div>
                      <div className="post-heading-title">
                        <p className="eyebrow">POSTO {index + 1}</p>
                        <h3>{post.role || "Novo posto"}</h3>
                      </div>
                      <div className="post-actions">
                        <button className="button button-quiet" type="button" onClick={() => duplicatePost(index)}>Duplicar</button>
                        <button className="button button-danger" type="button" onClick={() => removePost(index)} disabled={input.posts.length <= 1} aria-label={`Remover posto ${index + 1}`}>Remover</button>
                      </div>
                    </div>

                    <div className="form-grid post-main-fields">
                      <Field label="Identificador" id={`post-${post.id}-code`}>
                        <input id={`post-${post.id}-code`} value={post.code} onChange={(event) => updatePostField(index, "code", event.target.value)} />
                      </Field>
                      <Field label="Função" id={`post-${post.id}-role`}>
                        <input id={`post-${post.id}-role`} value={post.role} placeholder="Ex.: Servente de limpeza" onChange={(event) => updatePostField(index, "role", event.target.value)} />
                      </Field>
                      <Field label="Escala" id={`post-${post.id}-schedule`} hint="A sugestão de 12x36 considera atendimento todos os dias; a de 24h considera revezamento em 12x36. Após ajuste manual, o valor não muda ao trocar de escala. Confira a escala real.">
                        <select id={`post-${post.id}-schedule`} aria-describedby={`post-${post.id}-schedule-hint`} value={post.schedule} onChange={(event) => updatePostField(index, "schedule", event.target.value)}>
                          {schedules.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </Field>
                      <Field label="Salário-base (R$)" id={`post-${post.id}-salary`}>
                        <CurrencyInput id={`post-${post.id}-salary`} value={post.salaryBase} onChange={(value) => updatePostField(index, "salaryBase", value)} />
                      </Field>
                      <Field label="Quantidade de postos" id={`post-${post.id}-quantity`}>
                        <CoverageNumberInput id={`post-${post.id}-quantity`} value={post.quantity} allowZero onChange={(value) => updatePostField(index, "quantity", value)} />
                      </Field>
                      <Field label="Profissionais por posto (fator de cobertura)" id={`post-${post.id}-coverage`} hint="Quantas pessoas atendem ou se revezam em um posto. Ex.: para um diarista por posto, use 1, mesmo com 10 postos. Ajuste conforme a escala real.">
                        <CoverageNumberInput key={`${post.id}-${post.schedule}`} id={`post-${post.id}-coverage`} value={post.coverageFactor} describedBy={`post-${post.id}-coverage-hint post-${post.id}-coverage-total`} onChange={(value) => updatePostField(index, "coverageFactor", value)} />
                        <small className="field-hint" id={`post-${post.id}-coverage-total`} aria-live="polite">{describeCoverage(post.quantity, post.coverageFactor)}</small>
                      </Field>
                    </div>

                    <details className="post-details">
                      <summary>Adicionais e benefícios</summary>
                      <div className="subsection">
                        <h4>Remuneração e adicionais</h4>
                        <div className="form-grid">
                          <PercentField label="Insalubridade" id={`post-${post.id}-insalubrity`} value={toPercentInput(post.allowances.insalubrityRate)} onChange={(value) => updateAllowance(index, "insalubrityRate", value, true)} />
                          <Field label="Base de insalubridade (R$)" id={`post-${post.id}-insalubrity-base`}>
                            <CurrencyInput id={`post-${post.id}-insalubrity-base`} value={post.allowances.insalubrityBase ?? "0"} onChange={(value) => updateAllowance(index, "insalubrityBase", value, false)} />
                          </Field>
                          <PercentField label="Periculosidade" id={`post-${post.id}-danger`} value={toPercentInput(post.allowances.dangerRate)} onChange={(value) => updateAllowance(index, "dangerRate", value, true)} />
                          <PercentField label="Adicional noturno" id={`post-${post.id}-night`} value={toPercentInput(post.allowances.nightRate)} onChange={(value) => updateAllowance(index, "nightRate", value, true)} />
                          <Field label="Base noturna (R$)" id={`post-${post.id}-night-base`}>
                            <CurrencyInput id={`post-${post.id}-night-base`} value={post.allowances.nightBase ?? "0"} onChange={(value) => updateAllowance(index, "nightBase", value, false)} />
                          </Field>
                        </div>
                      </div>
                      <div className="subsection">
                        <h4>Benefícios</h4>
                        <div className="form-grid">
                          <Field label="Tarifa de transporte (R$)" id={`post-${post.id}-fare`}>
                            <CurrencyInput id={`post-${post.id}-fare`} value={post.benefits.transportFare} onChange={(value) => updateBenefit(index, "transportFare", value)} />
                          </Field>
                          <Field label="Viagens por dia" id={`post-${post.id}-trips`}>
                            <input id={`post-${post.id}-trips`} type="number" min="0" step="0.1" value={post.benefits.transportTripsPerDay} onChange={(event) => updateBenefit(index, "transportTripsPerDay", event.target.value)} />
                          </Field>
                          <Field label="Vale-alimentação (R$)" id={`post-${post.id}-food`}>
                            <CurrencyInput id={`post-${post.id}-food`} value={post.benefits.foodAllowance} onChange={(value) => updateBenefit(index, "foodAllowance", value)} />
                          </Field>
                          <Field label="Coparticipação (R$)" id={`post-${post.id}-coparticipation`}>
                            <CurrencyInput id={`post-${post.id}-coparticipation`} value={post.benefits.employeeCoparticipation} onChange={(value) => updateBenefit(index, "employeeCoparticipation", value)} />
                          </Field>
                        </div>
                      </div>
                      <div className="toggle-list">
                        <ToggleField label="Prever substituto em férias" checked={post.replacement.vacationSubstitute} onChange={(value) => updateReplacement(index, "vacationSubstitute", value)} />
                        <ToggleField label="Prever substituto intrajornada" checked={post.replacement.intradaySubstitute} onChange={(value) => updateReplacement(index, "intradaySubstitute", value)} />
                      </div>
                    </details>
                  </article>
                ))}
              </div>

              <div className="panel-actions">
                <button className="button button-secondary" type="button" onClick={() => setActiveStep(1)}>
                  <span aria-hidden="true">←</span> Voltar aos parâmetros
                </button>
                <button className="button button-secondary" type="button" onClick={() => setActiveStep(3)}>
                  Continuar para insumos <span aria-hidden="true">→</span>
                </button>
              </div>
            </section>
          ) : activeStep === 3 ? (
            <InputsEditor
              input={input}
              contractResult={contractResult}
              onChange={(globalInputs) => setInput((current) => ({ ...current, globalInputs }))}
              benefitReferences={benefitReferences}
              onBenefitReferenceChange={(key, field, value) => setBenefitReferences((current) => ({
                ...current,
                [key]: { source: current[key]?.source ?? "", date: current[key]?.date ?? "", [field]: value },
              }))}
              onBenefitsChange={(postId, field, value) => setInput((current) => ({
                ...current,
                posts: current.posts.map((post) => post.id === postId
                  ? { ...post, benefits: { ...post.benefits, [field]: toMoneyInput(value) } }
                  : post),
              }))}
              renderAiHelp={(category, fields, onAccept) => {
                const post = input.posts.find((candidate) => fields.some((field) => field.label.startsWith(`Posto ${candidate.code} ·`)));
                return <AiFieldAssistance
                  category={category}
                  fields={fields}
                  context={{ postRole: post?.role || undefined, municipality: input.contract.municipalityId || undefined, referenceDate: input.referenceDate }}
                  onAccept={onAccept}
                />;
              }}
              onBack={() => setActiveStep(2)}
              onNext={() => setActiveStep(4)}
              formatCurrency={formatCurrency}
            />
          ) : (
            <AuditPanel
              input={input}
              result={result}
              notes={auditNotes}
              onNoteChange={(key, note) => setAuditNotes((current) => {
                const next = { ...current };
                if (note) next[key] = note;
                else delete next[key];
                return next;
              })}
              onGoToStep={setActiveStep}
              benefitReferences={benefitReferences}
              cctRecords={cctRecords}
              renewalProjection={renewalProjection}
              taxTransitionProjection={taxTransitionProjection}
              repactuationProjection={repactuationState.projection}
              linkedAccountProjection={linkedAccountProjection}
            />
          )}

          <section className="panel next-steps-panel">
            <div>
              <p className="eyebrow">SOBRE O RASCUNHO</p>
              <h2>Salvamento e exportação</h2>
              <p>Salve uma versão na sua conta quando quiser guardar a planilha. O Excel traz totais com fórmulas e valores em cache; o PDF apresenta o relatório do mesmo cálculo.</p>
            </div>
            <div className="next-step-chips"><span>PDF/A pendente</span></div>
          </section>
        </section>

        <aside className="summary-column" aria-label="Resumo financeiro em tempo real">
          <section className="summary-card">
            <div className="summary-card-heading">
              <div>
                <p className="eyebrow">RESUMO FINANCEIRO</p>
                <h2>Estimativa do cenário</h2>
              </div>
              <span className={`calculation-status ${result.status === "INVALID" ? "status-invalid" : result.status === "VALID_WITH_WARNINGS" ? "status-warning" : "status-valid"}`}>
                {result.status === "INVALID" ? "Verifique dados" : result.status === "VALID_WITH_WARNINGS" ? "Orientativo" : "Motor válido"}
              </span>
            </div>
            <div className="amount-block">
              <span>Valor mensal estimado</span>
              <strong>{result.status === "INVALID" ? "—" : formatCurrency(monthlyTotal)}</strong>
            </div>
            <div className="amount-block amount-secondary">
              <span>Valor global · {input.contract.durationMonths} meses</span>
              <strong>{result.status === "INVALID" ? "—" : formatCurrency(globalTotal)}</strong>
            </div>
            <ProcurementSummary
              settings={procurement}
              input={input}
              result={result}
              formatCurrency={formatCurrency}
            />
            <p className="summary-caption">Calculado pelo motor {result.engineVersion}. Valores não homologados exigem revisão técnica.</p>

            <div className="summary-export">
              <button className="button button-primary" type="button" onClick={() => void exportXlsx()} disabled={exportingXlsx || result.status === "INVALID"}>
                {exportingXlsx ? "Gerando…" : "Baixar Excel"}
              </button>
              <button className="button" type="button" onClick={() => void exportXlsx("pdf")} disabled={exportingXlsx || result.status === "INVALID"}>
                Baixar PDF
              </button>
              <small>{7 + input.posts.length + 2 + (repactuationState.projection ? 1 : 0) + (taxTransitionProjection ? 1 : 0)} abas · fórmulas com valor em cache</small>
              {exportError && <p className="field-error" role="alert">{exportError}</p>}
            </div>

            {result.validationErrors.length > 0 && (
              <div className="result-messages error-messages" role="alert">
                <strong>Não foi possível calcular:</strong>
                <ul>{result.validationErrors.map((error, index) => <li key={`${error.code}-${index}`}>{error.message}</li>)}</ul>
              </div>
            )}
            {result.warnings.length > 0 && (
              <details className="result-messages warning-messages">
                <summary>{result.warnings.length} alertas orientativos</summary>
                <ul>{result.warnings.map((warning, index) => <li key={`${warning.code}-${warning.entityId ?? "global"}-${index}`}>{warning.message}</li>)}</ul>
              </details>
            )}

            <div className="module-section">
              <div className="module-section-heading">
                <h3>Composição por módulo</h3>
                <div>
                  <button type="button" onClick={() => expandAll(true)}>Expandir</button>
                  <button type="button" onClick={() => expandAll(false)}>Recolher</button>
                </div>
              </div>
              <p className="module-note">Percentuais por item, arredondados para exibição. Parâmetros demonstrativos e não homologados.</p>
              {modules.length === 0 ? (
                <p className="empty-state">Preencha os dados do contrato para visualizar os módulos.</p>
              ) : (
                <div className="module-list">
                  {modules.map((module) => (
                    <details
                      className="module-accordion"
                      key={module.code}
                      open={expandedModules.has(module.code)}
                      onToggle={(event) => setModuleExpanded(module.code, event.currentTarget.open)}
                    >
                      <summary>
                        <span>
                          <span className="module-code">{module.code}</span>{moduleLabels[module.code] ?? module.label}
                          {module.code === "M6" && <small className="module-total-note">Preço final: inclui os módulos 1 a 5.</small>}
                        </span>
                        <strong>{formatCurrency(module.total)}</strong>
                      </summary>
                      <div className="rubric-list">
                        {module.rubrics.map((rubric) => (
                          <div className="rubric-row" key={rubric.code}>
                            <span>
                              {rubric.label}
                              {rubricRateNotes(contractResult?.posts ?? [], input.posts, module.code, rubric.code).map((note) => <small key={note}>{note}</small>)}
                            </span>
                            <strong>{formatCurrency(rubric.value)}</strong>
                          </div>
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </div>
          </section>
          <p className="aside-disclaimer">Ferramenta de apoio à decisão administrativa. Não substitui análise técnica ou manifestação jurídica.</p>
        </aside>
      </div>
      </>
      )}
      </main>
      )}
    </AccessShell>
  );
}

function StepButton({
  number,
  label,
  activeStep,
  disabled = false,
  onClick,
}: {
  number: number;
  label: string;
  activeStep: ActiveStep;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const active = activeStep === number;
  return (
    <button
      className={`step-button ${active ? "step-active" : ""} ${number < activeStep ? "step-previous" : ""} ${disabled ? "step-disabled" : ""}`}
      type="button"
      aria-current={active ? "step" : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="step-number">{number}</span>
      <span>{label}</span>
    </button>
  );
}

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <small id={`${id}-hint`} className="field-hint">{hint}</small>}
    </div>
  );
}

function PercentField({
  label,
  id,
  value,
  onChange,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} id={id}>
      <div className="input-suffix">
        <input id={id} type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} />
        <span>%</span>
      </div>
    </Field>
  );
}

function CoverageNumberInput({
  id,
  value,
  allowZero = false,
  describedBy,
  onChange,
}: {
  id: string;
  value: string;
  allowZero?: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(() => value.replace(".", ","));
  const normalized = draft.replace(",", ".");
  const valid = decimalInputPattern.test(draft) && (allowZero || new Decimal(normalized).gt(0));
  const errorId = `${id}-error`;

  return (
    <>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={draft}
        aria-invalid={!valid}
        aria-describedby={[describedBy, !valid ? errorId : undefined].filter(Boolean).join(" ") || undefined}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          const number = next.replace(",", ".");
          if (decimalInputPattern.test(next) && (allowZero || new Decimal(number).gt(0))) onChange(number);
        }}
      />
      {!valid && <small id={errorId} className="field-error">Informe um número {allowZero ? "não negativo" : "maior que zero"} com até duas casas decimais. O último valor válido continua no cálculo.</small>}
    </>
  );
}

function TaxPercentField({
  label,
  id,
  value,
  onChange,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(() => value.replace(".", ","));
  const valid = decimalInputPattern.test(draft);

  return (
    <Field label={label} id={id}>
      <div className="input-suffix">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={draft}
          aria-invalid={!valid}
          aria-describedby={!valid ? `${id}-error` : undefined}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (decimalInputPattern.test(next)) onChange(next.replace(",", "."));
          }}
        />
        <span>%</span>
      </div>
      {!valid && <small id={`${id}-error`} className="field-error">Informe um percentual não negativo com até duas casas decimais. O último valor válido continua aplicado.</small>}
    </Field>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="toggle-field">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
