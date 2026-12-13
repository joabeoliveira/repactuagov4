"use client";

import { useEffect, useState } from "react";
import { useAccess } from "./access-shell";
import { isPlanSnapshot, type PlanSnapshot } from "./plan-snapshot";

type SavedPlan = { id: string; title: string; currentVersion: number; updatedAt: string };

type Props = {
  snapshot: PlanSnapshot;
  selectedPlanId: string | null;
  onSelectedPlanChange: (id: string | null) => void;
  onLoad: (snapshot: PlanSnapshot) => void;
};

async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json();
  if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "Não foi possível acessar as planilhas.");
  return body;
}

export function PlanManager({ snapshot, selectedPlanId, onSelectedPlanChange, onLoad }: Props) {
  const { user, loading: accessLoading, openAccount } = useAccess();
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [title, setTitle] = useState("");
  const [loadingList, setLoadingList] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    onSelectedPlanChange(null);
    setTitle("");
    if (!user) {
      setPlans([]);
      setLoadingList(false);
      return () => { active = false; };
    }
    setLoadingList(true);
    requestJson("/api/plans").then((data) => {
      if (active) setPlans(Array.isArray(data.plans) ? data.plans as SavedPlan[] : []);
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar as planilhas.");
    }).finally(() => {
      if (active) setLoadingList(false);
    });
    return () => { active = false; };
  }, [user?.id, onSelectedPlanChange]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) { openAccount(); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const url = selectedPlanId ? `/api/plans/${encodeURIComponent(selectedPlanId)}` : "/api/plans";
      const result = await requestJson(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: title.trim(), snapshot }),
      });
      onSelectedPlanChange(result.id as string);
      setMessage(`Versão ${result.currentVersion} salva na sua conta.`);
      const data = await requestJson("/api/plans");
      setPlans(Array.isArray(data.plans) ? data.plans as SavedPlan[] : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar a planilha.");
    } finally { setBusy(false); }
  }

  async function openPlan(plan: SavedPlan) {
    if (!window.confirm("Abrir esta versão substituirá os dados que estão na tela. Deseja continuar?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await requestJson(`/api/plans/${encodeURIComponent(plan.id)}`);
      if (!isPlanSnapshot(data.plan?.snapshot)) throw new Error("Esta versão não pode ser aberta por esta versão do sistema.");
      onLoad(data.plan.snapshot);
      onSelectedPlanChange(plan.id);
      setTitle(plan.title);
      setMessage(`Versão ${data.plan.currentVersion} aberta. Os dados atuais da tela foram substituídos.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível abrir a planilha.");
    } finally { setBusy(false); }
  }

  async function archivePlan(plan: SavedPlan) {
    if (!window.confirm(`Arquivar “${plan.title}”? As versões continuam preservadas e deixam de aparecer na lista.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await requestJson(`/api/plans/${encodeURIComponent(plan.id)}`, { method: "DELETE" });
      setPlans((current) => current.filter((item) => item.id !== plan.id));
      if (selectedPlanId === plan.id) {
        onSelectedPlanChange(null);
        setTitle("");
      }
      setMessage("Planilha arquivada. As versões foram preservadas no histórico da conta.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível arquivar a planilha.");
    } finally { setBusy(false); }
  }

  return (
    <details className="plan-manager">
      <summary>Planilhas salvas</summary>
      <div className="plan-manager-content">
        <p className="field-note">As versões ficam vinculadas à sua conta. Salvar exige login; o rascunho da tela continua disponível sem login nesta sessão.</p>
        {user ? (
          <>
            <form className="plan-manager-save" onSubmit={(event) => void save(event)}>
              <label className="field" htmlFor="saved-plan-title">Título da planilha
                <input id="saved-plan-title" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Limpeza predial · processo 123" />
              </label>
              <div className="plan-manager-actions">
                <button className="button button-primary" type="submit" disabled={busy || !title.trim()}>{busy ? "Salvando…" : selectedPlanId ? "Salvar nova versão" : "Salvar na minha conta"}</button>
                {selectedPlanId && <button className="button button-secondary" type="button" disabled={busy} onClick={() => { onSelectedPlanChange(null); setTitle(""); setMessage("A próxima gravação criará uma nova planilha."); }}>Salvar como nova planilha</button>}
              </div>
            </form>
            <div className="plan-manager-list" aria-label="Suas planilhas">
              <h3>Minhas planilhas</h3>
              {loadingList ? <p className="field-note" role="status">Carregando planilhas…</p> : plans.length === 0 ? <p className="field-note">Nenhuma planilha salva nesta conta.</p> : plans.map((plan) => (
                <article className="plan-manager-row" key={plan.id}>
                  <div><strong>{plan.title}</strong><small>Versão {plan.currentVersion} · {new Date(plan.updatedAt).toLocaleDateString("pt-BR")}</small></div>
                  <div className="plan-manager-row-actions">
                    <button className="button button-secondary" type="button" disabled={busy} onClick={() => void openPlan(plan)}>{selectedPlanId === plan.id ? "Abrir novamente" : "Abrir"}</button>
                    <button className="button button-quiet" type="button" disabled={busy} onClick={() => void archivePlan(plan)}>Arquivar</button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <button className="button button-secondary" type="button" disabled={accessLoading} onClick={openAccount}>{accessLoading ? "Verificando acesso…" : "Entrar para salvar ou abrir"}</button>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
        {message && <p className="field-note" role="status">{message}</p>}
      </div>
    </details>
  );
}
