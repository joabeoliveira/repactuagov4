"use client";

import { useEffect, useMemo, useState } from "react";

export type CctClauseClassification =
  | "OBRIGATORIA_TRABALHISTA"
  | "DEPENDE_ANALISE"
  | "VEDADA_NAO_VINCULANTE";

export type CctClauseRecord = {
  id: string;
  title: string;
  classification: CctClauseClassification;
  justification?: string;
};

export type CctLibraryRecord = {
  id: string;
  mediatorRegistration: string;
  laborUnionCategory: string;
  employerUnion: string;
  state: string;
  validFrom: string;
  validTo: string;
  documentUrl: string;
  status: "PENDENTE_CONFERENCIA";
  territorialScope?: string;
  reviewNote?: string;
  floorSalary?: string;
  foodAllowance?: string;
  clauses?: CctClauseRecord[];
};

type CctDraft = Omit<CctLibraryRecord, "id" | "status" | "floorSalary" | "foodAllowance" | "clauses">;

type ClauseDraft = {
  title: string;
  classification: CctClauseClassification;
  justification: string;
};

const CLAUSE_CLASSIFICATION_LABELS: Record<CctClauseClassification, string> = {
  OBRIGATORIA_TRABALHISTA: "Obrigatória trabalhista",
  DEPENDE_ANALISE: "Depende de análise / justificativa",
  VEDADA_NAO_VINCULANTE: "Vedada / não vinculante à Administração",
};

const emptyClauseDraft: ClauseDraft = {
  title: "",
  classification: "OBRIGATORIA_TRABALHISTA",
  justification: "",
};

type Props = {
  records: CctLibraryRecord[];
  onChange: (records: CctLibraryRecord[]) => void;
  onApplyCctValues?: (payload: {
    cctId: string;
    registration: string;
    salaryBase?: string;
    foodAllowance?: string;
  }) => void;
};

const states = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

const emptyDraft: CctDraft = {
  mediatorRegistration: "",
  laborUnionCategory: "",
  employerUnion: "",
  state: "",
  validFrom: "",
  validTo: "",
  documentUrl: "",
  territorialScope: "",
};

export const CCT_CANDIDATES: CctLibraryRecord[] = [
  {
    id: "mte-ba000020-2025",
    mediatorRegistration: "BA000020/2025",
    laborUnionCategory: "SINDICATO DOS TRAB. NAS EMP, NOS SERV. LIMPEZA PUB TERC PART FEIRA DE SANTANA E REGIAO",
    employerUnion: "SINDICATO DAS EMPRESAS DE SERVICOS E LIMPEZA AMBIENTAL DO ESTADO DA BAHIA - SEAC/BA",
    state: "BA",
    validFrom: "2025-01-01",
    validTo: "2026-12-31",
    documentUrl: "https://mediador.trabalho.gov.br/sistemas/mediador/Resumo/ResumoVisualizar?NrSolicitacao=MR001396%2F2025",
    territorialScope: "Amélia Rodrigues, Anguera, Conceição da Feira, Conceição do Jacuípe, Coração de Maria, Feira de Santana, Ipecaetá, Ipirá, Irará, Riachão do Jacuípe, Santa Bárbara, Santanópolis, Santo Estêvão, São Gonçalo dos Campos, Serra Preta, Serrinha e Tanquinho (BA).",
    reviewNote: "O extrato inclui Feira de Santana entre 17 municípios e a categoria de empresas de asseio e conservação e trabalhadores em limpeza pública e particular; vigência de 01/01/2025 a 31/12/2026. É uma correspondência inicial de território e categoria, não homologação. O extrato não lista aditivo. Em 13/12/2026 não foi identificado sucessor registrado no Mediador; o SEAC-BA publicou AGE para discutir a CCT 2027. Confirme o registro e o enquadramento antes de usar em 2027.",
    status: "PENDENTE_CONFERENCIA",
  },
  {
    id: "mte-to000012-2026",
    mediatorRegistration: "TO000012/2026",
    laborUnionCategory: "SINTECAP/TO — Sindicato dos Trabalhadores em Empresas de Asseio, Conservação Ambiental e Pública do Estado do Tocantins",
    employerUnion: "SINDICATO DAS EMPRESAS DE ASSEIO, CONSERVAÇÃO, LIMPEZA URBANA E TERCEIRIZAÇÃO DE MÃO-DE-OBRA DO ESTADO DO TOCANTINS - SEAC-TO",
    state: "TO",
    validFrom: "2026-01-01",
    validTo: "2027-12-31",
    documentUrl: "https://mediador.trabalho.gov.br/sistemas/mediador/Resumo/ResumoVisualizar?nrSolicitacao=MR002367%2F2026",
    territorialScope: "Abrangência territorial indicada no extrato: Tocantins (TO). A categoria e o enquadramento para o contrato devem ser conferidos.",
    reviewNote: "Vigência até 31/12/2027 no extrato. Esta candidata abrange limpeza ambiental, exceto limpeza pública e urbana; para limpeza pública/urbana há instrumento distinto TO000036/2026 (MR012418/2026). Confirme atividade e enquadramento sindical do contrato antes de usar.",
    status: "PENDENTE_CONFERENCIA",
  },
  {
    id: "mte-to000036-2026",
    mediatorRegistration: "TO000036/2026",
    laborUnionCategory: "SINTECAP/TO — Sindicato dos Trabalhadores em Empresas de Asseio, Conservação Ambiental e Pública do Estado do Tocantins",
    employerUnion: "SINDICATO DAS EMPRESAS DE ASSEIO, CONSERVAÇÃO, LIMPEZA URBANA E TERCEIRIZAÇÃO DE MÃO-DE-OBRA DO ESTADO DO TOCANTINS - SEAC-TO",
    state: "TO",
    validFrom: "2026-01-01",
    validTo: "2027-12-31",
    documentUrl: "https://mediador.trabalho.gov.br/sistemas/mediador/Resumo/ResumoVisualizar?NrSolicitacao=MR012418%2F2026",
    territorialScope: "Tocantins (TO); limpeza pública e urbana, parques, jardins e áreas verdes, exceto limpeza ambiental.",
    reviewNote: "Referência distinta da TO000012/2026: abrange limpeza pública e urbana, parques, jardins e áreas verdes, exceto limpeza ambiental. Vigência de 01/01/2026 a 31/12/2027; confirme atividade e enquadramento sindical do contrato antes de usar.",
    status: "PENDENTE_CONFERENCIA",
  },
];

function parseDocumentUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function formatDate(value: string): string {
  if (!value) return "Data não informada";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function normalizeOptionalDecimal(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return undefined;
  return /^\d+(?:\.\d+)?$/.test(trimmed) ? trimmed : undefined;
}

export function CctLibraryPanel({ records, onChange, onApplyCctValues }: Props) {
  const [draft, setDraft] = useState<CctDraft>(emptyDraft);
  const [clauseDrafts, setClauseDrafts] = useState<Record<string, ClauseDraft>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [catalog, setCatalog] = useState<CctLibraryRecord[]>(CCT_CANDIDATES);
  const [fallbackCatalog, setFallbackCatalog] = useState<CctLibraryRecord[]>(CCT_CANDIDATES);
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "fallback">("loading");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogStateFilter, setCatalogStateFilter] = useState("");
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);

  async function loadCatalog(nextPage = page, query = catalogQuery, state = catalogStateFilter, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(nextPage), pageSize: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (state) params.set("state", state);
    const response = await fetch(`/api/ccts?${params}`, { signal });
    if (!response.ok) throw new Error("Catálogo indisponível");
    const data: { records?: CctLibraryRecord[]; totalPages?: number; total?: number } = await response.json();
    if (!Array.isArray(data.records)) throw new Error("Catálogo inválido");
    setCatalog(data.records);
    setCatalogTotal(data.total ?? data.records.length);
    setTotalPages(Math.max(1, data.totalPages ?? 1));
    setPage(nextPage);
    setCatalogState("ready");
  }

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(1, "", "", controller.signal).catch((cause: unknown) => {
      if (cause instanceof Error && cause.name === "AbortError") return;
      setFallbackCatalog(CCT_CANDIDATES);
      setCatalogState("fallback");
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (catalogState !== "ready") return;
    const controller = new AbortController();
    setCatalogLoading(true);
    const timer = window.setTimeout(() => {
      loadCatalog(1, catalogQuery, catalogStateFilter, controller.signal).catch((cause: unknown) => {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setCatalogState("fallback");
        setFallbackCatalog(CCT_CANDIDATES);
      }).finally(() => setCatalogLoading(false));
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); setCatalogLoading(false); };
  }, [catalogQuery, catalogStateFilter, catalogState]);

  const visibleCatalog = useMemo(() => {
    const records = catalogState === "fallback" ? fallbackCatalog : catalog;
    return records;
  }, [catalog, fallbackCatalog, catalogState]);

  async function changePage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || catalogLoading) return;
    setCatalogLoading(true);
    try { await loadCatalog(nextPage, catalogQuery, catalogStateFilter); }
    catch { setCatalogState("fallback"); setFallbackCatalog(CCT_CANDIDATES); }
    finally { setCatalogLoading(false); }
  }

  function updateDraft(field: keyof CctDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
    setMessage("");
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const registration = draft.mediatorRegistration.trim();
    const laborUnionCategory = draft.laborUnionCategory.trim();
    const employerUnion = draft.employerUnion.trim();
    const documentUrl = parseDocumentUrl(draft.documentUrl.trim());

    if (!registration || !laborUnionCategory || !employerUnion || !draft.state || !draft.validFrom || !draft.validTo || !documentUrl) {
      setError("Preencha os campos obrigatórios e informe uma URL http ou https válida para o documento.");
      return;
    }
    if (draft.validTo < draft.validFrom) {
      setError("A data final da vigência deve ser igual ou posterior à data inicial.");
      return;
    }

    const duplicate = records.some((record) =>
      record.mediatorRegistration.toLocaleLowerCase("pt-BR") === registration.toLocaleLowerCase("pt-BR")
      && record.state === draft.state
      && record.validFrom === draft.validFrom
      && record.validTo === draft.validTo,
    );
    if (duplicate) {
      setError("Já existe um registro com este número, UF e período de vigência.");
      return;
    }

    const record: CctLibraryRecord = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      ...draft,
      mediatorRegistration: registration,
      laborUnionCategory,
      employerUnion,
      documentUrl: documentUrl.href,
      status: "PENDENTE_CONFERENCIA",
    };
    onChange([...records, record]);
    setDraft(emptyDraft);
    setMessage("Referência adicionada ao rascunho desta planilha. Salve uma versão para guardá-la na sua conta; ela ainda não foi conferida ou homologada.");
  }

  function remove(record: CctLibraryRecord) {
    if (!window.confirm(`Remover a referência ${record.mediatorRegistration} da lista desta sessão?`)) return;
    onChange(records.filter((item) => item.id !== record.id));
    setMessage("Referência removida do rascunho desta planilha. Salve uma nova versão para guardar a remoção.");
    setError("");
  }

  function addCandidate(candidate: CctLibraryRecord) {
    if (records.some((record) => record.mediatorRegistration === candidate.mediatorRegistration)) return;
    const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    onChange([...records, { ...candidate, id }]);
    setMessage(`${candidate.mediatorRegistration} adicionada como referência candidata, pendente de conferência.`);
    setError("");
  }

  async function publish(record: CctLibraryRecord) {
    setPublishingId(record.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/ccts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(record),
      });
      const data: { record?: CctLibraryRecord; error?: string } = await response.json();
      if (!response.ok || !data.record) throw new Error(data.error ?? "Não foi possível compartilhar a referência.");
      setCatalog((current) => [data.record!, ...current]);
      setMessage(`${record.mediatorRegistration} compartilhada na biblioteca como candidata pendente de conferência.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível compartilhar a referência.");
    } finally {
      setPublishingId(null);
    }
  }

  function updateRecord(recordId: string, updater: (record: CctLibraryRecord) => CctLibraryRecord) {
    onChange(records.map((item) => (item.id === recordId ? updater(item) : item)));
  }

  function getClauseDraft(recordId: string): ClauseDraft {
    return clauseDrafts[recordId] ?? emptyClauseDraft;
  }

  function updateClauseDraft(recordId: string, patch: Partial<ClauseDraft>) {
    setClauseDrafts((current) => ({
      ...current,
      [recordId]: { ...(current[recordId] ?? emptyClauseDraft), ...patch },
    }));
    setError("");
  }

  function addClause(record: CctLibraryRecord) {
    const currentDraft = getClauseDraft(record.id);
    const title = currentDraft.title.trim();
    if (!title) {
      setError(`Informe a identificação ou título da cláusula em ${record.mediatorRegistration}.`);
      return;
    }
    const justification = currentDraft.justification.trim();
    const clause: CctClauseRecord = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title,
      classification: currentDraft.classification,
      ...(justification ? { justification } : {}),
    };
    updateRecord(record.id, (item) => ({
      ...item,
      clauses: [...(item.clauses ?? []), clause],
    }));
    setClauseDrafts((current) => ({ ...current, [record.id]: emptyClauseDraft }));
    setError("");
    setMessage(
      clause.classification === "VEDADA_NAO_VINCULANTE"
        ? `Cláusula "${title}" registrada como vedada/não vinculante à Administração em ${record.mediatorRegistration} (somente memória de análise).`
        : `Cláusula "${title}" adicionada à triagem de ${record.mediatorRegistration}.`,
    );
  }

  function updateClause(recordId: string, clauseId: string, patch: Partial<CctClauseRecord>) {
    updateRecord(recordId, (item) => ({
      ...item,
      clauses: (item.clauses ?? []).map((clause) => (clause.id === clauseId ? { ...clause, ...patch } : clause)),
    }));
  }

  function removeClause(recordId: string, clauseId: string) {
    updateRecord(recordId, (item) => ({
      ...item,
      clauses: (item.clauses ?? []).filter((clause) => clause.id !== clauseId),
    }));
  }

  function applyValuesToPosts(record: CctLibraryRecord) {
    if (!onApplyCctValues) return;
    const rawSalary = record.floorSalary?.trim() ?? "";
    const rawFood = record.foodAllowance?.trim() ?? "";
    const salaryBase = normalizeOptionalDecimal(rawSalary);
    const foodAllowance = normalizeOptionalDecimal(rawFood);
    if ((rawSalary && !salaryBase) || (rawFood && !foodAllowance)) {
      setError(`Informe valores numéricos não negativos para piso salarial e vale-alimentação em ${record.mediatorRegistration}.`);
      return;
    }
    if (!salaryBase && !foodAllowance) {
      setError(`Preencha ao menos o piso salarial ou o vale-alimentação em ${record.mediatorRegistration} antes de aplicar aos postos.`);
      return;
    }
    onApplyCctValues({
      cctId: record.id,
      registration: record.mediatorRegistration,
      ...(salaryBase ? { salaryBase } : {}),
      ...(foodAllowance ? { foodAllowance } : {}),
    });
    setError("");
    setMessage(`Valores orientativos de ${record.mediatorRegistration} aplicados aos postos. Confira enquadramento, vigência e memória de cálculo.`);
  }

  return (
    <section className="panel" aria-labelledby="cct-library-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">REFERÊNCIAS COLETIVAS</p>
          <h2 id="cct-library-title">Biblioteca de CCTs</h2>
        </div>
        <span className="draft-tag">Rascunho · não homologado</span>
      </div>
      <p className="section-lead">
        Selecione uma referência encontrada no Mediador ou cadastre outra. O sistema não interpreta cláusulas
        nem altera benefícios ou cálculos com base na convenção.
      </p>
      <p className="field-note">A biblioteca reúne candidatas compartilhadas. Ao adicionar uma delas, uma cópia entra nesta planilha. Salve uma versão para guardar sua seleção. Confira autenticidade, vigência, aditivos, categoria e abrangência antes de usar.</p>

      <div className="cct-catalog-filters">
        <label className="field" htmlFor="cct-catalog-query">
          <span>Buscar na biblioteca</span>
          <input id="cct-catalog-query" type="search" value={catalogQuery} onChange={(event) => setCatalogQuery(event.target.value)} placeholder="Número, categoria ou município" />
        </label>
        <label className="field" htmlFor="cct-catalog-state">
          <span>Filtrar por UF</span>
          <select id="cct-catalog-state" value={catalogStateFilter} onChange={(event) => setCatalogStateFilter(event.target.value)}>
            <option value="">Todas as UFs</option>
            {states.map((state) => <option key={state} value={state}>{state}</option>)}
          </select>
        </label>
      </div>
      {(catalogState === "loading" || catalogLoading) && <p className="field-note" role="status">Consultando biblioteca compartilhada…</p>}
      {catalogState === "fallback" && <p className="field-note" role="status">A biblioteca compartilhada está indisponível. As candidatas incluídas no aplicativo continuam disponíveis.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="field-note" role="status">{message}</p>}

      <div className="cct-candidate-list" aria-label="CCTs candidatas da biblioteca">
        {catalogState === "ready" && visibleCatalog.length === 0 && <div className="empty-inputs">Nenhuma candidata corresponde aos filtros. Ajuste a busca ou cadastre uma referência abaixo.</div>}
        {visibleCatalog.map((candidate) => {
          const added = records.some((record) => record.mediatorRegistration === candidate.mediatorRegistration);
          return (
            <article className="cct-candidate-card" key={candidate.id}>
              <div className="panel-heading">
                <div>
                  <h3>{candidate.mediatorRegistration} · {candidate.state}</h3>
                  <p className="field-note">Vigência indicada no extrato: {formatDate(candidate.validFrom)} a {formatDate(candidate.validTo)}</p>
                </div>
                <span className="audit-badge audit-attention">Candidata</span>
              </div>
              {candidate.territorialScope && <p>{candidate.territorialScope}</p>}
              {candidate.reviewNote && <details className="cct-candidate-details"><summary>Observações para conferência</summary><p className="field-note">{candidate.reviewNote}</p></details>}
              <div className="cct-candidate-actions">
                <a href={candidate.documentUrl} target="_blank" rel="noreferrer">Consultar documento de referência</a>
                <button className="button button-quiet" type="button" disabled={added} onClick={() => addCandidate(candidate)}>
                  {added ? "Já está nesta planilha" : "Adicionar à planilha"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {catalogState === "ready" && catalogTotal > 0 && <nav className="cct-pagination" aria-label="Paginação da biblioteca de CCTs">
        <span className="field-note">{catalogTotal} referência(s) · página {page} de {totalPages}</span>
        <div>
          <button className="button button-quiet" type="button" disabled={page <= 1 || catalogLoading} onClick={() => void changePage(page - 1)}>Anterior</button>
          <button className="button button-quiet" type="button" disabled={page >= totalPages || catalogLoading} onClick={() => void changePage(page + 1)}>Próxima</button>
        </div>
      </nav>}

      <form className="admin-content" onSubmit={submit}>
        <h3>Cadastrar referência nesta planilha</h3>
        <p className="field-note">Depois de cadastrar, você pode compartilhá-la na biblioteca se estiver conectado à sua conta. O compartilhamento não homologa o documento.</p>
        <div className="form-grid">
          <label className="field">
            <span>Número de registro no Mediador/MTE</span>
            <input required maxLength={80} value={draft.mediatorRegistration} onChange={(event) => updateDraft("mediatorRegistration", event.target.value)} />
          </label>
          <label className="field">
            <span>UF</span>
            <select required value={draft.state} onChange={(event) => updateDraft("state", event.target.value)}>
              <option value="">Selecione</option>
              {states.map((state) => <option key={state} value={state}>{state}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Sindicato laboral / categoria</span>
            <input required maxLength={180} value={draft.laborUnionCategory} onChange={(event) => updateDraft("laborUnionCategory", event.target.value)} />
          </label>
          <label className="field">
            <span>Sindicato patronal / empresa</span>
            <input required maxLength={180} value={draft.employerUnion} onChange={(event) => updateDraft("employerUnion", event.target.value)} />
          </label>
          <label className="field">
            <span>Início da vigência</span>
            <input required type="date" value={draft.validFrom} onChange={(event) => updateDraft("validFrom", event.target.value)} />
          </label>
          <label className="field">
            <span>Fim da vigência</span>
            <input required type="date" min={draft.validFrom || undefined} value={draft.validTo} onChange={(event) => updateDraft("validTo", event.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>URL do documento de referência</span>
          <input required type="url" inputMode="url" maxLength={2048} value={draft.documentUrl} onChange={(event) => updateDraft("documentUrl", event.target.value)} aria-describedby="cct-source-hint" />
          <small id="cct-source-hint" className="field-hint">A URL é registrada para consulta. O sistema ainda não confirma autenticidade nem conteúdo.</small>
        </label>
        <label className="field">
          <span>Abrangência territorial informada no documento</span>
          <textarea rows={3} maxLength={1800} value={draft.territorialScope ?? ""} onChange={(event) => updateDraft("territorialScope", event.target.value)} />
          <small className="field-hint">Registre municípios e UF para apoiar a conferência do enquadramento. Este texto não é validado pelo sistema.</small>
        </label>
        <button className="button button-primary" type="submit">Adicionar referência</button>
      </form>

      <section className="audit-section" aria-labelledby="cct-records-title">
        <h3 id="cct-records-title">Referências cadastradas <span className="audit-count">{records.length}</span></h3>
        {records.length === 0 ? (
          <div className="empty-inputs">
            Nenhuma referência nesta sessão. Adicione uma CCT para organizar sua identificação e o link do documento.
          </div>
        ) : (
          <div className="audit-list">
            {records.map((record) => {
              const clauses = record.clauses ?? [];
              const clauseDraft = getClauseDraft(record.id);
              const blockedClausesCount = clauses.filter((clause) => clause.classification === "VEDADA_NAO_VINCULANTE").length;
              return (
                <article className="audit-item-body" key={record.id}>
                  <div className="panel-heading">
                    <div>
                      <h4>{record.mediatorRegistration} · {record.state}</h4>
                      <p className="field-note">Vigência: {formatDate(record.validFrom)} a {formatDate(record.validTo)}</p>
                    </div>
                    <span className="audit-badge audit-attention">Não homologada</span>
                  </div>
                  <p><strong>Categoria/sindicato laboral:</strong> {record.laborUnionCategory}</p>
                  <p><strong>Sindicato patronal:</strong> {record.employerUnion}</p>
                  {record.territorialScope && <p><strong>Abrangência informada:</strong> {record.territorialScope}</p>}
                  {record.reviewNote && <p className="field-note">{record.reviewNote}</p>}
                  <p><a href={record.documentUrl} target="_blank" rel="noreferrer">Abrir documento de referência</a></p>

                  <details className="cct-candidate-details">
                    <summary>
                      Triagem orientativa de cláusulas (art. 135, § 1º, Lei 14.133/2021)
                      {clauses.length > 0 ? ` · ${clauses.length} cláusula(s)` : ""}
                    </summary>
                    <p className="field-note">
                      Registro orientativo para apoiar a conferência pelo servidor. Os valores e classificações abaixo não
                      homologam a convenção nem substituem a análise jurídica e técnica do processo.
                    </p>

                    <div className="form-grid">
                      <label className="field" htmlFor={`cct-floor-${record.id}`}>
                        <span>Piso salarial informado na CCT (R$)</span>
                        <input
                          id={`cct-floor-${record.id}`}
                          type="text"
                          inputMode="decimal"
                          maxLength={30}
                          placeholder="Ex.: 1850.00"
                          value={record.floorSalary ?? ""}
                          onChange={(event) => updateRecord(record.id, (item) => ({ ...item, floorSalary: event.target.value }))}
                        />
                      </label>
                      <label className="field" htmlFor={`cct-food-${record.id}`}>
                        <span>Vale-alimentação informado na CCT (R$)</span>
                        <input
                          id={`cct-food-${record.id}`}
                          type="text"
                          inputMode="decimal"
                          maxLength={30}
                          placeholder="Ex.: 520.00"
                          value={record.foodAllowance ?? ""}
                          onChange={(event) => updateRecord(record.id, (item) => ({ ...item, foodAllowance: event.target.value }))}
                        />
                      </label>
                    </div>

                    {onApplyCctValues && (
                      <div className="cct-candidate-actions">
                        <button className="button button-quiet" type="button" onClick={() => applyValuesToPosts(record)}>
                          Aplicar piso e VA aos postos
                        </button>
                        <small className="field-hint">
                          Ação orientativa: atualiza os campos informados nos postos da sessão para revisão posterior pelo servidor.
                        </small>
                      </div>
                    )}

                    <div className="admin-content">
                      <h5>Cláusulas econômicas triadas ({clauses.length})</h5>
                      {blockedClausesCount > 0 && (
                        <p className="field-note" role="status">
                          Atenção orientativa: {blockedClausesCount} cláusula(s) marcada(s) como vedada/não vinculante à Administração
                          (art. 135, § 1º, da Lei nº 14.133/2021). O registro permanece disponível apenas como memória de análise e não bloqueia o cálculo.
                        </p>
                      )}

                      <div className="form-grid">
                        <label className="field" htmlFor={`cct-clause-title-${record.id}`}>
                          <span>Cláusula econômica da CCT</span>
                          <input
                            id={`cct-clause-title-${record.id}`}
                            type="text"
                            maxLength={200}
                            placeholder="Ex.: Cláusula 12ª — Auxílio-alimentação"
                            value={clauseDraft.title}
                            onChange={(event) => updateClauseDraft(record.id, { title: event.target.value })}
                          />
                        </label>
                        <label className="field" htmlFor={`cct-clause-class-${record.id}`}>
                          <span>Classificação orientativa</span>
                          <select
                            id={`cct-clause-class-${record.id}`}
                            value={clauseDraft.classification}
                            onChange={(event) => updateClauseDraft(record.id, { classification: event.target.value as CctClauseClassification })}
                          >
                            <option value="OBRIGATORIA_TRABALHISTA">{CLAUSE_CLASSIFICATION_LABELS.OBRIGATORIA_TRABALHISTA}</option>
                            <option value="DEPENDE_ANALISE">{CLAUSE_CLASSIFICATION_LABELS.DEPENDE_ANALISE}</option>
                            <option value="VEDADA_NAO_VINCULANTE">{CLAUSE_CLASSIFICATION_LABELS.VEDADA_NAO_VINCULANTE}</option>
                          </select>
                        </label>
                      </div>
                      <label className="field" htmlFor={`cct-clause-just-${record.id}`}>
                        <span>Justificativa / observação de análise (opcional)</span>
                        <textarea
                          id={`cct-clause-just-${record.id}`}
                          rows={2}
                          maxLength={1000}
                          placeholder="Registre o fundamento técnico, número da cláusula ou motivo da não vinculação."
                          value={clauseDraft.justification}
                          onChange={(event) => updateClauseDraft(record.id, { justification: event.target.value })}
                        />
                      </label>
                      <button className="button button-quiet" type="button" onClick={() => addClause(record)}>
                        Adicionar cláusula
                      </button>

                      {clauses.length > 0 && (
                        <div className="audit-list">
                          {clauses.map((clause) => (
                            <div className="audit-item-body" key={clause.id}>
                              <div className="panel-heading">
                                <strong>{clause.title}</strong>
                                <span
                                  className={`audit-badge ${clause.classification === "OBRIGATORIA_TRABALHISTA" ? "audit-info" : "audit-attention"}`}
                                >
                                  {CLAUSE_CLASSIFICATION_LABELS[clause.classification]}
                                </span>
                              </div>
                              {clause.classification === "VEDADA_NAO_VINCULANTE" && (
                                <p className="field-note" role="status">
                                  Aviso orientativo (não bloqueante): pelo art. 135, § 1º, da Lei nº 14.133/2021, a Administração não se vincula a
                                  cláusulas de caráter não trabalhista ou direcionadas exclusivamente a contratos públicos. Avalie a exclusão na planilha.
                                </p>
                              )}
                              <div className="form-grid">
                                <label className="field" htmlFor={`cct-clause-edit-class-${clause.id}`}>
                                  <span>Alterar classificação</span>
                                  <select
                                    id={`cct-clause-edit-class-${clause.id}`}
                                    value={clause.classification}
                                    onChange={(event) =>
                                      updateClause(record.id, clause.id, {
                                        classification: event.target.value as CctClauseClassification,
                                      })}
                                  >
                                    <option value="OBRIGATORIA_TRABALHISTA">{CLAUSE_CLASSIFICATION_LABELS.OBRIGATORIA_TRABALHISTA}</option>
                                    <option value="DEPENDE_ANALISE">{CLAUSE_CLASSIFICATION_LABELS.DEPENDE_ANALISE}</option>
                                    <option value="VEDADA_NAO_VINCULANTE">{CLAUSE_CLASSIFICATION_LABELS.VEDADA_NAO_VINCULANTE}</option>
                                  </select>
                                </label>
                                <label className="field" htmlFor={`cct-clause-edit-just-${clause.id}`}>
                                  <span>Justificativa</span>
                                  <input
                                    id={`cct-clause-edit-just-${clause.id}`}
                                    type="text"
                                    maxLength={1000}
                                    placeholder="Fundamento ou observação para revisão"
                                    value={clause.justification ?? ""}
                                    onChange={(event) =>
                                      updateClause(record.id, clause.id, {
                                        justification: event.target.value || undefined,
                                      })}
                                  />
                                </label>
                              </div>
                              <button className="button button-quiet" type="button" onClick={() => removeClause(record.id, clause.id)}>
                                Remover cláusula
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </details>

                  {!catalog.some((candidate) => candidate.mediatorRegistration === record.mediatorRegistration) && (
                    <button className="button button-quiet" type="button" disabled={publishingId === record.id} onClick={() => publish(record)}>
                      {publishingId === record.id ? "Compartilhando…" : "Compartilhar na biblioteca"}
                    </button>
                  )}
                  <button className="button button-quiet" type="button" onClick={() => remove(record)}>Remover da sessão</button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
