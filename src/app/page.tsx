"use client";

import { useMemo, useState } from "react";
import { calculate, Decimal } from "../../dist/src/engine/index.js";
import type {
  CalculationInput,
  PostInput,
  ReplacementInput,
  TaxProfile,
} from "@/engine/types";
import { createDemoInput, parameterLabels } from "./demo-input";
import { InputsEditor } from "./inputs-editor";
import { AuditPanel } from "./audit-panel";
import type { AuditNotes } from "./audit-panel";

type ActiveStep = 1 | 2 | 3 | 4;
type PostTextField = "code" | "role" | "schedule" | "quantity" | "coverageFactor" | "salaryBase";
type AllowanceField = "insalubrityRate" | "insalubrityBase" | "dangerRate" | "nightRate" | "nightBase";
type BenefitField = "transportFare" | "transportTripsPerDay" | "foodAllowance" | "employeeCoparticipation";
type TaxRateField = "pis" | "cofins";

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

function formatCurrency(value: string): string {
  const [whole = "0", cents = "00"] = new Decimal(value).toFixed(2).split(".");
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cents}`;
}

function formatPercent(value: string): string {
  return `${toPercentInput(value)}%`;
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
  const [input, setInput] = useState<CalculationInput>(createDemoInput);
  const [activeStep, setActiveStep] = useState<ActiveStep>(1);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set(["M1"]));
  const [auditNotes, setAuditNotes] = useState<AuditNotes>({});
  const result = useMemo(() => calculate(input), [input]);
  const contractResult = result.contracts[0];
  const monthlyTotal = contractResult?.totalMonthly ?? "0";
  const globalTotal = new Decimal(monthlyTotal).times(input.contract.durationMonths).toFixed(2);
  const modules = contractResult?.modules ?? [];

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

  function updateProfileType(value: "LUCRO_PRESUMIDO" | "LUCRO_REAL") {
    setInput((current) => ({
      ...current,
      taxProfile: value === "LUCRO_REAL"
        ? { type: value, effectivePis: "0", effectiveCofins: "0" }
        : { type: value, pis: "0", cofins: "0" },
    }));
  }

  function updateTaxRate(field: TaxRateField, value: string) {
    const rate = toRate(value);
    setInput((current) => {
      if (current.taxProfile.type === "LUCRO_REAL") {
        return {
          ...current,
          taxProfile: field === "pis"
            ? { ...current.taxProfile, effectivePis: rate }
            : { ...current.taxProfile, effectiveCofins: rate },
        };
      }
      if (current.taxProfile.type === "LUCRO_PRESUMIDO") {
        return {
          ...current,
          taxProfile: field === "pis"
            ? { ...current.taxProfile, pis: rate }
            : { ...current.taxProfile, cofins: rate },
        };
      }
      return current;
    });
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
    setInput((current) => ({
      ...current,
      posts: current.posts.map((post, postIndex) =>
        postIndex === index
          ? { ...post, [field]: field === "quantity" || field === "coverageFactor" || field === "salaryBase" ? toMoneyInput(value) : value }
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
    setInput((current) => {
      const source = current.posts[index];
      if (!source) return current;
      const duplicate: PostInput = {
        ...source,
        id: `post-${Date.now()}`,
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

  function resetDemo() {
    if (!window.confirm("Restaurar o modelo inicial? Os dados preenchidos nesta sessão serão perdidos.")) return;
    setInput(createDemoInput());
    setAuditNotes({});
    setActiveStep(1);
    setExpandedModules(new Set(["M1"]));
  }

  function setModuleExpanded(code: string, expanded: boolean) {
    setExpandedModules((current) => {
      const next = new Set(current);
      if (expanded) next.add(code);
      else next.delete(code);
      return next;
    });
  }

  function expandAll(expanded: boolean) {
    setExpandedModules(expanded ? new Set(modules.map((module) => module.code)) : new Set());
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="PlanilhaGov, página inicial">
          <span className="brand-mark" aria-hidden="true">PG</span>
          <span>
            <strong>PlanilhaGov</strong>
            <small>Formação de preços</small>
          </span>
        </a>
        <div className="topbar-meta">
          <span className="local-badge"><span aria-hidden="true" /> Rascunho local</span>
          <button className="button button-quiet" type="button" onClick={resetDemo}>Reiniciar modelo</button>
        </div>
      </header>

      <section className="intro">
        <p className="eyebrow">PLANEJAMENTO DA CONTRATAÇÃO</p>
        <h1>Planilha de custos e formação de preços</h1>
        <p>Monte um cenário DEMO e acompanhe a memória de cálculo. Os dados ficam somente nesta sessão do navegador.</p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">i</span>
        <p>
          <strong>Ambiente demonstrativo.</strong> Este sistema é uma ferramenta de apoio e não substitui análise técnica ou jurídica.
          Os parâmetros de partida não estão homologados; revise-os antes de interpretar qualquer resultado.
        </p>
      </div>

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

              <div className="template-card">
                <div className="template-icon" aria-hidden="true">↗</div>
                <div>
                  <strong>Modelo inicial: limpeza · 44 horas</strong>
                  <p>Estrutura de posto demonstrativa, sem salário, benefícios ou regras legais pré-homologados.</p>
                </div>
                <button className="button button-quiet" type="button" onClick={resetDemo}>Restaurar</button>
              </div>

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

              <fieldset className="form-section">
                <legend>Regime e perfil tributário</legend>
                <div className="choice-row">
                  <label className="choice-card selected">
                    <input type="radio" name="regime" value="DEMO" checked readOnly />
                    <span><strong>Com DEMO</strong><small>Motor implementado para este cenário.</small></span>
                  </label>
                  <label className="choice-card disabled-choice">
                    <input type="radio" name="regime" disabled />
                    <span><strong>Sem DEMO</strong><small>Regime ainda não implementado.</small></span>
                  </label>
                </div>
                <div className="form-grid tax-fields">
                  <Field label="Perfil tributário" id="tax-profile">
                    <select
                      id="tax-profile"
                      value={input.taxProfile.type}
                      onChange={(event) => updateProfileType(event.target.value === "LUCRO_REAL" ? "LUCRO_REAL" : "LUCRO_PRESUMIDO")}
                    >
                      <option value="LUCRO_PRESUMIDO">Lucro presumido</option>
                      <option value="LUCRO_REAL">Lucro real</option>
                    </select>
                  </Field>
                  <PercentField label="PIS" id="tax-pis" value={toPercentInput(taxRate(input.taxProfile, "pis"))} onChange={(value) => updateTaxRate("pis", value)} />
                  <PercentField label="COFINS" id="tax-cofins" value={toPercentInput(taxRate(input.taxProfile, "cofins"))} onChange={(value) => updateTaxRate("cofins", value)} />
                </div>
                <p className="field-note">As alíquotas são entradas do rascunho; confirme regime, período e valores com a equipe responsável.</p>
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

              <div className="panel-actions">
                <span className="autosave-note">Rascunho não é salvo após fechar ou atualizar a página.</span>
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
              <p className="section-lead">Informe os dados de cada posto. A escala é descritiva; o fator de cobertura é informado manualmente.</p>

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
                      <Field label="Escala" id={`post-${post.id}-schedule`}>
                        <select id={`post-${post.id}-schedule`} value={post.schedule} onChange={(event) => updatePostField(index, "schedule", event.target.value)}>
                          {schedules.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </Field>
                      <Field label="Salário-base (R$)" id={`post-${post.id}-salary`}>
                        <input id={`post-${post.id}-salary`} type="number" min="0" step="0.01" value={post.salaryBase} onChange={(event) => updatePostField(index, "salaryBase", event.target.value)} />
                      </Field>
                      <Field label="Quantidade de postos" id={`post-${post.id}-quantity`}>
                        <input id={`post-${post.id}-quantity`} type="number" min="0" step="0.01" value={post.quantity} onChange={(event) => updatePostField(index, "quantity", event.target.value)} />
                      </Field>
                      <Field label="Fator de cobertura" id={`post-${post.id}-coverage`} hint="Informe e valide conforme a escala.">
                        <input id={`post-${post.id}-coverage`} aria-describedby={`post-${post.id}-coverage-hint`} type="number" min="0" step="0.01" value={post.coverageFactor} onChange={(event) => updatePostField(index, "coverageFactor", event.target.value)} />
                      </Field>
                    </div>

                    <details className="post-details">
                      <summary>Adicionais e benefícios</summary>
                      <div className="subsection">
                        <h4>Remuneração e adicionais</h4>
                        <div className="form-grid">
                          <PercentField label="Insalubridade" id={`post-${post.id}-insalubrity`} value={toPercentInput(post.allowances.insalubrityRate)} onChange={(value) => updateAllowance(index, "insalubrityRate", value, true)} />
                          <Field label="Base de insalubridade (R$)" id={`post-${post.id}-insalubrity-base`}>
                            <input id={`post-${post.id}-insalubrity-base`} type="number" min="0" step="0.01" value={post.allowances.insalubrityBase ?? "0"} onChange={(event) => updateAllowance(index, "insalubrityBase", event.target.value, false)} />
                          </Field>
                          <PercentField label="Periculosidade" id={`post-${post.id}-danger`} value={toPercentInput(post.allowances.dangerRate)} onChange={(value) => updateAllowance(index, "dangerRate", value, true)} />
                          <PercentField label="Adicional noturno" id={`post-${post.id}-night`} value={toPercentInput(post.allowances.nightRate)} onChange={(value) => updateAllowance(index, "nightRate", value, true)} />
                          <Field label="Base noturna (R$)" id={`post-${post.id}-night-base`}>
                            <input id={`post-${post.id}-night-base`} type="number" min="0" step="0.01" value={post.allowances.nightBase ?? "0"} onChange={(event) => updateAllowance(index, "nightBase", event.target.value, false)} />
                          </Field>
                        </div>
                      </div>
                      <div className="subsection">
                        <h4>Benefícios</h4>
                        <div className="form-grid">
                          <Field label="Tarifa de transporte (R$)" id={`post-${post.id}-fare`}>
                            <input id={`post-${post.id}-fare`} type="number" min="0" step="0.01" value={post.benefits.transportFare} onChange={(event) => updateBenefit(index, "transportFare", event.target.value)} />
                          </Field>
                          <Field label="Viagens por dia" id={`post-${post.id}-trips`}>
                            <input id={`post-${post.id}-trips`} type="number" min="0" step="0.1" value={post.benefits.transportTripsPerDay} onChange={(event) => updateBenefit(index, "transportTripsPerDay", event.target.value)} />
                          </Field>
                          <Field label="Vale-alimentação (R$)" id={`post-${post.id}-food`}>
                            <input id={`post-${post.id}-food`} type="number" min="0" step="0.01" value={post.benefits.foodAllowance} onChange={(event) => updateBenefit(index, "foodAllowance", event.target.value)} />
                          </Field>
                          <Field label="Coparticipação (R$)" id={`post-${post.id}-coparticipation`}>
                            <input id={`post-${post.id}-coparticipation`} type="number" min="0" step="0.01" value={post.benefits.employeeCoparticipation} onChange={(event) => updateBenefit(index, "employeeCoparticipation", event.target.value)} />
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
            />
          )}

          <section className="panel next-steps-panel">
            <div>
              <p className="eyebrow">PRÓXIMAS ETAPAS</p>
              <h2>Etapas ainda não disponíveis</h2>
              <p>A visão analítica e as exportações serão implementadas nas próximas entregas. Nenhuma informação é salva em servidor.</p>
            </div>
            <div className="next-step-chips"><span>Visão analítica</span><span>Exportações</span></div>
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
            <p className="summary-caption">Calculado pelo motor {result.engineVersion}. Valores não homologados exigem revisão técnica.</p>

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
                        <span><span className="module-code">{module.code}</span>{moduleLabels[module.code] ?? module.label}</span>
                        <strong>{formatCurrency(module.total)}</strong>
                      </summary>
                      <div className="rubric-list">
                        {module.rubrics.map((rubric) => (
                          <div className="rubric-row" key={rubric.code}>
                            <span>
                              {rubric.label}
                              {rubric.rate !== undefined && <small>{formatPercent(rubric.rate)}</small>}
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

      <footer className="page-footer">
        <span>PlanilhaGov · ambiente demonstrativo</span>
        <span>Dados não persistidos · sem autenticação ou backend</span>
      </footer>
    </main>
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
