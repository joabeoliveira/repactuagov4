"use client";

import { useState } from "react";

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
};

type CctDraft = Omit<CctLibraryRecord, "id" | "status">;

type Props = {
  records: CctLibraryRecord[];
  onChange: (records: CctLibraryRecord[]) => void;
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

export function CctLibraryPanel({ records, onChange }: Props) {
  const [draft, setDraft] = useState<CctDraft>(emptyDraft);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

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
      <p className="field-note">As referências pertencem a esta planilha. Salve uma versão para guardá-las. Confira autenticidade, vigência, aditivos, categoria e abrangência antes de usar.</p>

      <div className="cct-candidate-list" aria-label="CCTs candidatas localizadas no Mediador">
        {CCT_CANDIDATES.map((candidate) => {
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
              <p>{candidate.territorialScope}</p>
              <p className="field-note">{candidate.reviewNote}</p>
              <div className="cct-candidate-actions">
                <a href={candidate.documentUrl} target="_blank" rel="noreferrer">Consultar extrato no Mediador</a>
                <button className="button button-quiet" type="button" disabled={added} onClick={() => addCandidate(candidate)}>
                  {added ? "Já está nesta planilha" : "Adicionar à planilha"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <form className="admin-content" onSubmit={submit}>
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
        {error && <p className="field-error" role="alert">{error}</p>}
        {message && <p className="field-note" role="status">{message}</p>}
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
            {records.map((record) => (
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
                <button className="button button-quiet" type="button" onClick={() => remove(record)}>Remover da sessão</button>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
