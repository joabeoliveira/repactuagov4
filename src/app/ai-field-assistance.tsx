"use client";

import { useState } from "react";
import { useAccess } from "./access-shell";
import type { AiFieldCategory, AiFieldCandidate } from "@/server/field-assistance";

export type { AiFieldCategory, AiFieldCandidate } from "@/server/field-assistance";
export type AiFieldDescriptor = { key: string; label: string; value: string; kind: "text" | "decimal" };

type Props = {
  category: AiFieldCategory;
  fields: AiFieldDescriptor[];
  context?: { postRole?: string; municipality?: string; referenceDate?: string };
  onAccept: (candidates: AiFieldCandidate[]) => void;
};

async function requestAssistance(category: AiFieldCategory, fields: AiFieldDescriptor[], context?: Props["context"]) {
  const response = await fetch("/api/ai/assistance", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      category,
      fields: fields.map(({ key, label, value }) => ({ key, label, currentValue: value })),
      context,
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Não foi possível obter sugestões.");
  return data as { provider: string; suggestions: AiFieldCandidate[] };
}

export function AiFieldAssistance({ category, fields, context, onAccept }: Props) {
  const { user, loading, openAccount } = useAccess();
  const [suggestions, setSuggestions] = useState<AiFieldCandidate[]>([]);
  const [provider, setProvider] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function generate() {
    setBusy(true); setError(""); setMessage(""); setSuggestions([]); setProvider("");
    try {
      const result = await requestAssistance(category, fields, context);
      setSuggestions(result.suggestions); setProvider(result.provider);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível obter sugestões.");
    } finally { setBusy(false); }
  }

  function accept(candidates: AiFieldCandidate[]) {
    const currentByKey = new Map(fields.map((field) => [field.key, field.value]));
    const applicable = candidates.filter((candidate) => candidate.suggestion !== null &&
      currentByKey.get(candidate.fieldKey) === candidate.currentValue && candidate.suggestion !== currentByKey.get(candidate.fieldKey));
    if (!applicable.length) {
      setMessage("Os campos foram alterados desde a sugestão; gere uma nova rodada para evitar substituir suas edições.");
      return;
    }
    onAccept(applicable);
    setMessage(applicable.length === 1 ? "Sugestão aceita. Revise o campo e os efeitos no cálculo." : `${applicable.length} sugestões aceitas. Revise os campos e o cálculo.`);
  }

  const applicableCount = suggestions.filter((candidate) => candidate.suggestion !== null &&
    fields.some((field) => field.key === candidate.fieldKey && field.value === candidate.currentValue && field.value !== candidate.suggestion)).length;

  return (
    <section className="ai-field-assistance" aria-label="Ajuda contextual com inteligência artificial">
      <div className="ai-field-assistance-heading">
        <div>
          <strong>Ajuda para preencher</strong>
          <p className="field-note">As sugestões são demonstrativas e consomem uma consulta do seu limite diário. Não envie dados pessoais ou sigilosos.</p>
        </div>
        {loading ? <span className="field-note" role="status">Verificando acesso…</span> : user ? (
          <button className="button button-secondary" type="button" onClick={() => void generate()} disabled={busy || fields.length === 0}>
            {busy ? "Gerando…" : suggestions.length ? "Gerar novas sugestões" : "Sugerir preenchimento com IA"}
          </button>
        ) : <button className="button button-secondary" type="button" onClick={openAccount}>Entrar para usar a IA</button>}
      </div>
      {!user && !loading && <p className="field-note">A planilha continua disponível sem login. Entre para acessar sugestões com IA.</p>}
      {provider && <p className="field-note">Resposta de {provider}. Confira os documentos e parâmetros aplicáveis antes de usar.</p>}
      {suggestions.map((candidate) => {
        const current = fields.find((field) => field.key === candidate.fieldKey)?.value;
        const alreadyApplied = candidate.suggestion !== null && current === candidate.suggestion;
        const stale = current !== candidate.currentValue && !alreadyApplied;
        return <article className="ai-field-candidate" key={candidate.fieldKey}>
          <div className="ai-field-candidate-copy">
            <strong>{candidate.label}</strong>
            {candidate.suggestion !== null && <p className="ai-field-candidate-value">{candidate.suggestion}</p>}
            <p className="field-note">{candidate.guidance}</p>
            {stale && <p className="field-note">O campo mudou após esta sugestão; gere novas sugestões para este conteúdo.</p>}
          </div>
          {candidate.suggestion !== null && <button className="button button-quiet" type="button" disabled={stale || alreadyApplied} onClick={() => accept([candidate])}>
            {alreadyApplied ? "Já no campo" : "Aceitar"}
          </button>}
        </article>;
      })}
      {suggestions.length > 1 && applicableCount > 0 && <button className="button button-secondary" type="button" onClick={() => accept(suggestions)}>
        Aceitar todas as {applicableCount} sugestões aplicáveis
      </button>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="field-note" role="status">{message}</p>}
    </section>
  );
}
