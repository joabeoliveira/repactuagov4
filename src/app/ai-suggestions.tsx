"use client";

import { useEffect, useState } from "react";
import type { InputItem, PostInput } from "@/engine/types";
import type { Suggestion } from "@/server/research";

type User = { id: string; email: string; name: string; role?: string | null };

async function api(url: string, body?: unknown) {
  const response = await fetch(url, body === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Não foi possível concluir a operação.");
  return data;
}

export function AiSuggestions({ posts, onAdd, formatCurrency }: {
  posts: PostInput[];
  onAdd: (item: InputItem) => void;
  formatCurrency: (value: string) => string;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [provider, setProvider] = useState("");
  const [selectedPost, setSelectedPost] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [selectedUser, setSelectedUser] = useState("");
  const [limit, setLimit] = useState("30");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    api("/api/auth/get-session").then((session) => {
      if (active && session?.user) setUser(session.user);
    }).catch(() => {
      if (active) setError("O acesso à pesquisa de IA está indisponível. Confira a configuração do servidor.");
    });
    return () => { active = false; };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Operação indisponível."); }
    finally { setBusy(false); }
  }

  async function loadUsers() {
    const data = await api("/api/auth/admin/list-users?limit=100");
    setUsers(data.users);
  }

  return (
    <div className="ai-panel">
      <h3>Sugestões de insumos com IA</h3>
      <p className="field-note">Consulte as fontes e confirme preços, datas e adequação antes de usar. As sugestões não substituem pesquisa de preços ou análise técnica.</p>
      {!user ? (
        <form onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const data = await api("/api/auth/sign-in/email", { email, password });
            setUser(data.user); setPassword("");
          });
        }}>
          <div className="form-grid">
            <label className="field">E-mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="field">Senha<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          </div>
          <button className="button button-secondary" disabled={busy} type="submit">Entrar para pesquisar</button>
          <p className="field-note">Acesso somente para usuários cadastrados pelo administrador.</p>
        </form>
      ) : (
        <>
          <p>Conectado: {user.name} <button type="button" className="button button-quiet" onClick={() => void run(async () => { await api("/api/auth/sign-out", {}); setUser(null); setItems([]); })}>Sair</button></p>
          <form onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              setItems([]); setProvider("");
              const data = await api("/api/ai/suggestions", { query });
              setItems(data.suggestions); setProvider(data.provider);
            });
          }}>
            <label className="field">O que deseja pesquisar?
              <input value={query} minLength={3} maxLength={200} required onChange={(event) => setQuery(event.target.value)} placeholder="Ex.: uniformes para equipe de limpeza" />
            </label>
            <p className="field-note">O texto informado será enviado aos provedores de IA e busca. Não inclua dados pessoais, sigilosos ou credenciais. A consulta pode gerar custos e conta no limite diário, mesmo em caso de falha.</p>
            <button type="submit" className="button button-secondary" disabled={busy}>{busy ? "Pesquisando..." : "Pesquisar sugestões"}</button>
          </form>
          {provider && <p className="field-note">Pesquisa por {provider}. Preços e datas precisam ser conferidos diretamente nas fontes.</p>}
          {items.length > 0 && (
            <label className="field">Posto vinculado às sugestões
              <select value={selectedPost} onChange={(event) => setSelectedPost(event.target.value)}>
                <option value="">Selecione um posto</option>
                {posts.map((post) => <option value={post.id} key={post.id}>{post.code} · {post.role || "Sem função"}</option>)}
              </select>
            </label>
          )}
          {items.map((item, index) => (
            <div className="ai-suggestion" key={`${item.source}-${index}`}>
              <strong>{item.label}</strong> · {formatCurrency(item.price)}<br />
              <a href={item.source} target="_blank" rel="noopener noreferrer">Abrir fonte</a> · Data informada pela IA: {item.sourceDate}
              <button type="button" className="button button-secondary" disabled={!posts.some((post) => post.id === selectedPost)} onClick={() => {
                if (!posts.some((post) => post.id === selectedPost)) return;
                onAdd({
                  id: `ia-${crypto.randomUUID()}`, label: item.label, category: item.category, allocation: "EMPLOYEE",
                  postId: selectedPost, quantity: "1", unitValue: item.price, residualValue: "0", usefulLifeMonths: "12",
                  priceSource: `Sugestão de IA, confirmar: ${item.source}`, researchedAt: "", allocationReason: "",
                });
                setItems((current) => current.filter((_, currentIndex) => currentIndex !== index));
                setMessage("Item adicionado. Revise quantidade, vida útil, fonte e data da pesquisa.");
              }}>Adicionar à planilha</button>
            </div>
          ))}
          {items.length > 0 && !posts.some((post) => post.id === selectedPost) && <p className="field-note">Selecione o posto antes de adicionar uma sugestão.</p>}
          {user.role === "admin" && (
            <details>
              <summary>Administração de usuários</summary>
              <form onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await api("/api/auth/admin/create-user", { email: adminEmail, password: adminPassword, name: adminName, role: "user" });
                  setAdminPassword(""); setAdminEmail(""); setAdminName(""); setMessage("Usuário cadastrado."); await loadUsers();
                });
              }}>
                <div className="form-grid">
                  <label className="field">Nome<input required value={adminName} onChange={(e) => setAdminName(e.target.value)} /></label>
                  <label className="field">E-mail<input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} /></label>
                  <label className="field">Senha inicial (mínimo 12 caracteres)<input required type="password" minLength={12} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} /></label>
                </div>
                <button className="button button-secondary" disabled={busy}>Cadastrar usuário</button>
              </form>
              <button type="button" className="button button-secondary" disabled={busy} onClick={() => void run(loadUsers)}>Carregar usuários</button>
              {users.length > 0 && (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => { await api("/api/ai/limit", { userId: selectedUser, limit: Number(limit) }); setMessage("Limite atualizado."); });
                }}>
                  <label className="field">Usuário
                    <select required value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)}>
                      <option value="">Selecione</option>{users.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.email}</option>)}
                    </select>
                  </label>
                  <label className="field">Consultas por dia<input type="number" min="0" max="10000" required value={limit} onChange={(e) => setLimit(e.target.value)} /></label>
                  <button className="button button-secondary" disabled={busy}>Atualizar limite</button>
                </form>
              )}
              {selectedUser && <form onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await api("/api/auth/admin/set-user-password", { userId: selectedUser, newPassword: resetPassword });
                  await api("/api/auth/admin/revoke-user-sessions", { userId: selectedUser });
                  setResetPassword(""); setMessage("Senha redefinida e sessões encerradas.");
                });
              }}>
                <label className="field">Nova senha para o usuário selecionado<input type="password" minLength={12} required value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} /></label>
                <button className="button button-secondary" disabled={busy}>Redefinir senha</button>
              </form>}
            </details>
          )}
        </>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="field-note" role="status">{message}</p>}
    </div>
  );
}
