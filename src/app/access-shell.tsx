"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

export type AccessUser = { id: string; email: string; name: string; role?: string | null };

type Panel = "login" | "account" | "admin";
export type AppArea = "dashboard" | "ai-builder" | "pcfp" | "dispensa" | "srp" | "service-plan" | "analytics" | "proposal-analysis" | "repactuation" | "readjustment" | "rebalance" | "tax-transition" | "renewal" | "linked-account" | "amendments" | "measurement" | "settings";
type AccessContextValue = {
  user: AccessUser | null;
  loading: boolean;
  openAccount: () => void;
};

type NavigationIconName = "dashboard" | "pcfp" | "recomposition" | "settings" | "tender" | "direct" | "registry" | "repactuation" | "adjustment" | "balance" | "users" | "general" | "spark" | "sheet";

function NavigationIcon({ name }: { name: NavigationIconName }) {
  const paths: Record<NavigationIconName, React.ReactNode> = {
    dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="4" rx="1.5" /><rect x="13.5" y="10.5" width="7" height="10" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    pcfp: <><path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" /><path d="M14 3.5v5h5M9 13h6M9 17h6" /></>,
    recomposition: <><path d="M20 7v5h-5" /><path d="M4.7 9a7 7 0 0 1 12-2L20 12M4 17v-5h5" /><path d="M19.3 15a7 7 0 0 1-12 2L4 12" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.2.9-1.3 2.2-1.4-.6a7.7 7.7 0 0 1-1.6.9l-.2 1.5h-2.6l-.3-1.5a7.7 7.7 0 0 1-1.6-.9l-1.4.6L9 16l1.2-.9a7.6 7.6 0 0 1 0-1.9L9 12.3l1.3-2.2 1.4.6a7.7 7.7 0 0 1 1.6-.9l.3-1.5h2.6l.2 1.5a7.7 7.7 0 0 1 1.6.9l1.4-.6 1.3 2.2-1.2.9a7.6 7.6 0 0 1-.1 1.8Z" transform="translate(-1 -1)" /></>,
    tender: <><path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" /><path d="M14 3.5v5h5M9 13h6M9 17h4" /></>,
    direct: <><path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" /><path d="M12 12 4 8m8 4 8-4m-8 4v8" /></>,
    registry: <><path d="M4 5.5h16v13H4z" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
    repactuation: <><path d="M4 7h16M4 12h16M4 17h10" /><path d="m17 16 2 2 3-4" /></>,
    adjustment: <><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="11" cy="17" r="2" /></>,
    balance: <><path d="M12 3v18M5 7h14M7 7l-4 7h8L7 7Zm10 0-4 7h8l-4-7ZM8 21h8" /></>,
    users: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 11a3.5 3.5 0 1 0 0-7m4 16v-1.5a4 4 0 0 0-3-3.9" /></>,
    general: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9h.01" /></>,
    spark: <><path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9 12 3.5Z" /><path d="M18.5 16v4M16.5 18h4" /></>,
    sheet: <><rect x="3.5" y="4.5" width="17" height="15" rx="1.5" /><path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v15" /></>,
  };
  return <svg className="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function SidebarChevron() {
  return <svg className="sidebar-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
}

function areaLabel(area: AppArea): string {
  switch (area) {
    case "dashboard": return "Painel";
    case "ai-builder": return "Montar com IA";
    case "pcfp": return "Forma\u00e7\u00e3o de pre\u00e7os";
    case "dispensa": return "Dispensa de licita\u00e7\u00e3o";
    case "srp": return "Sistema de Registro de Pre\u00e7os";
    case "service-plan": return "Sem DEMO \u00b7 itens de servi\u00e7o";
    case "analytics": return "Vis\u00e3o anal\u00edtica";
    case "proposal-analysis": return "An\u00e1lise de propostas";
    case "repactuation": return "Repactua\u00e7\u00e3o";
    case "readjustment": return "Reajuste em sentido estrito";
    case "rebalance": return "Reequil\u00edbrio / revis\u00e3o";
    case "tax-transition": return "Revis\u00e3o Tribut\u00e1ria CBS/IBS";
    case "renewal": return "Renova\u00e7\u00e3o";
    case "linked-account": return "Conta-Dep\u00f3sito Vinculada";
    case "amendments": return "Altera\u00e7\u00f5es contratuais";
    case "measurement": return "Medi\u00e7\u00e3o mensal e IMR";
    case "settings": return "Configura\u00e7\u00f5es gerais";
  }
}

function moduleLabel(area: AppArea): string {
  if (area === "repactuation" || area === "readjustment" || area === "rebalance") return "Recomposição";
  if (area === "tax-transition" || area === "renewal" || area === "linked-account" || area === "amendments" || area === "measurement") return "Apoio contratual";
  if (area === "settings") return "Configurações";
  if (area === "dashboard") return "Painel";
  return "PCFP";
}

function breadcrumbSection(area: AppArea): string {
  if (area === "dashboard") return "Vis\u00e3o geral";
  if (area === "dispensa") return "Contrata\u00e7\u00e3o direta";
  if (area === "srp") return "Registro de pre\u00e7os";
  if (area === "proposal-analysis") return "Julgamento";
  if (area === "settings") return "Configura\u00e7\u00f5es";
  if (area === "repactuation" || area === "readjustment" || area === "rebalance") return "Recomposi\u00e7\u00e3o de custos";
  if (area === "tax-transition" || area === "renewal" || area === "linked-account" || area === "amendments" || area === "measurement") return "Apoio contratual";
  return "Licita\u00e7\u00e3o";
}

function TopbarChevron({ direction = "down" }: { direction?: "down" | "right" }) {
  return <svg className={`topbar-chevron topbar-chevron-${direction}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4.5 6 3.5 3.5L11.5 6" /></svg>;
}

function ProductGridIcon() {
  return <svg className="product-grid-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1" /><rect x="12" y="3" width="5" height="5" rx="1" /><rect x="3" y="12" width="5" height="5" rx="1" /><rect x="12" y="12" width="5" height="5" rx="1" /></svg>;
}

function HamburgerIcon({ close = false }: { close?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">{close ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}</svg>;
}

const AccessContext = createContext<AccessContextValue | null>(null);

export function useAccess() {
  const context = useContext(AccessContext);
  if (!context) throw new Error("useAccess deve ser usado dentro de AccessShell.");
  return context;
}

async function api(url: string, body?: unknown) {
  const response = await fetch(url, body === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Não foi possível concluir a operação.");
  return data;
}

export function AccessShell({ children, activeArea, onNavigate }: { children: React.ReactNode; activeArea: AppArea; onNavigate: (area: AppArea) => void }) {
  const [user, setUser] = useState<AccessUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [users, setUsers] = useState<AccessUser[]>([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [limit, setLimit] = useState("30");
  const [resetPassword, setResetPassword] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDetailsElement>(null);
  const productMenuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let active = true;
    api("/api/auth/get-session").then((session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      if (!nextUser) {
        window.location.replace("/login");
        return;
      }
      setUser(nextUser);
    }).catch(() => {
      if (active) setError("Não foi possível consultar a sessão. Confira a configuração do servidor.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!panel) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPanel(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileNavOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    function closeMenus(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!accountMenuRef.current?.contains(target)) accountMenuRef.current?.removeAttribute("open");
      if (!productMenuRef.current?.contains(target)) productMenuRef.current?.removeAttribute("open");
    }
    function closeMenusOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      accountMenuRef.current?.removeAttribute("open");
      productMenuRef.current?.removeAttribute("open");
    }
    document.addEventListener("pointerdown", closeMenus);
    window.addEventListener("keydown", closeMenusOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenus);
      window.removeEventListener("keydown", closeMenusOnEscape);
    };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Operação indisponível."); }
    finally { setBusy(false); }
  }

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const data = await api("/api/auth/sign-in/email", { email, password });
      setUser(data.user);
      setPassword("");
      setPanel(null);
    });
  }

  async function signOut() {
    await run(async () => {
      await api("/api/auth/sign-out", {});
      setUser(null);
      setUsers([]);
      setPanel(null);
      window.location.assign("/login");
    });
  }

  async function loadUsers() {
    const data = await api("/api/auth/admin/list-users?limit=100");
    setUsers(data.users);
  }

  function closeAccountMenu() {
    if (accountMenuRef.current) accountMenuRef.current.open = false;
  }

  function openAccountPanel() {
    closeAccountMenu();
    setError("");
    setMessage("");
    setPanel(user ? "account" : "login");
  }

  function openAdminPanel() {
    closeAccountMenu();
    setError("");
    setMessage("");
    setPanel("admin");
    void run(loadUsers);
  }

  const accessValue: AccessContextValue = {
    user,
    loading,
    openAccount: () => { setError(""); setMessage(""); setPanel(user ? "account" : "login"); },
  };

  return (
    <AccessContext.Provider value={accessValue}>
      <div className="app-frame">
        {mobileNavOpen && <button className="mobile-nav-overlay" type="button" aria-label="Fechar menu de navegação" onClick={() => setMobileNavOpen(false)} />}
        <aside className={`app-sidebar ${mobileNavOpen ? "mobile-nav-open" : ""}`} id="app-sidebar" aria-label="Menu lateral">
          <a className="sidebar-brand" href="#topo" aria-label="PlanilhaGov, ir ao início" onClick={() => setMobileNavOpen(false)}>
            <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h16M6 17V9m4 8V9m4 8V9m4 8V9M3 7l9-4 9 4v1H3V7Z" /></svg></span>
            <span><strong>PlanilhaGov</strong><small>Formação de preços</small></span>
          </a>
          <button className="sidebar-mobile-close" type="button" aria-label="Fechar menu de navegação" onClick={() => setMobileNavOpen(false)}><HamburgerIcon close /></button>
          <nav className="sidebar-nav" aria-label="Navegação principal">
            <details className="sidebar-overview" open>
              <summary className="sidebar-section-trigger"><span>Visão geral</span><SidebarChevron /></summary>
              <button className={`sidebar-link ${activeArea === "dashboard" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "dashboard" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("dashboard"); }}>
                <NavigationIcon name="dashboard" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Painel</span><small className="sidebar-item-status">Início e modelos</small></span>
              </button>
            </details>
            <details className="sidebar-menu-group" open>
              <summary className="sidebar-section-trigger"><span>PCFP</span><span className="sidebar-count">7</span><SidebarChevron /></summary>
              <div className="sidebar-subnav">
                <button className={`sidebar-link ${activeArea === "ai-builder" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "ai-builder" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("ai-builder"); }}>
                  <NavigationIcon name="spark" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Montar com IA</span><small className="sidebar-item-status">Rascunho rápido</small></span>
                </button>
                <button className={`sidebar-link ${activeArea === "pcfp" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "pcfp" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("pcfp"); }}>
                  <NavigationIcon name="tender" /><span>{"Licita\u00e7\u00e3o"}</span>
                </button>
                <button className={`sidebar-link ${activeArea === "service-plan" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "service-plan" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("service-plan"); }}>
                  <NavigationIcon name="direct" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Sem DEMO</span><small className="sidebar-item-status">Itens de serviço</small></span>
                </button>
                <button className={`sidebar-link ${activeArea === "analytics" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "analytics" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("analytics"); }}>
                  <NavigationIcon name="registry" /><span className="sidebar-link-copy"><span className="sidebar-link-label">{"Vis\u00e3o anal\u00edtica"}</span><small className="sidebar-item-status">Módulos 1 a 6</small></span>
                </button>
                <button className={`sidebar-link ${activeArea === "proposal-analysis" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "proposal-analysis" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("proposal-analysis"); }}>
                  <NavigationIcon name="balance" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Análise de propostas</span><small className="sidebar-item-status">Exequibilidade · RF04</small></span>
                </button>
                <button className={`sidebar-link ${activeArea === "dispensa" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "dispensa" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("dispensa"); }}>
                  <NavigationIcon name="direct" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Dispensa de licitação</span><small className="sidebar-item-status">Art. 75, Lei 14.133</small></span>
                </button>
                <button className={`sidebar-link ${activeArea === "srp" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "srp" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("srp"); }}>
                  <NavigationIcon name="registry" /><span className="sidebar-link-copy"><span className="sidebar-link-label">SRP</span><small className="sidebar-item-status">Registro de preços</small></span>
                </button>
              </div>
            </details>
            <details className="sidebar-menu-group">
              <summary className="sidebar-section-trigger"><span>Recomposição de custos</span><span className="sidebar-count">3</span><SidebarChevron /></summary>
              <div className="sidebar-subnav">
                <button className={`sidebar-link ${activeArea === "repactuation" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "repactuation" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("repactuation"); }}><NavigationIcon name="repactuation" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Repactuação</span><small className="sidebar-item-status">Simulação disponível</small></span></button>
                <button className={`sidebar-link ${activeArea === "readjustment" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "readjustment" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("readjustment"); }}><NavigationIcon name="adjustment" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Reajuste</span><small className="sidebar-item-status">Simulação disponível</small></span></button>
                <button className={`sidebar-link ${activeArea === "rebalance" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "rebalance" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("rebalance"); }}><NavigationIcon name="balance" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Reequilíbrio/Revisão</span><small className="sidebar-item-status">Simulação disponível</small></span></button>
              </div>
            </details>
            <details className="sidebar-menu-group">
              <summary className="sidebar-section-trigger"><span>Apoio contratual</span><span className="sidebar-count">5</span><SidebarChevron /></summary>
              <div className="sidebar-subnav">
                <button className={`sidebar-link ${activeArea === "tax-transition" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "tax-transition" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("tax-transition"); }}><NavigationIcon name="adjustment" /><span>{"Revis\u00e3o Tribut\u00e1ria CBS/IBS"}</span></button>
                <button className={`sidebar-link ${activeArea === "renewal" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "renewal" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("renewal"); }}><NavigationIcon name="balance" /><span>{"Renova\u00e7\u00e3o (Ano 2+)"}</span></button>
                <button className={`sidebar-link ${activeArea === "linked-account" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "linked-account" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("linked-account"); }}><NavigationIcon name="general" /><span>{"Conta-Dep\u00f3sito Vinculada"}</span></button>
                <button className={`sidebar-link ${activeArea === "amendments" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "amendments" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("amendments"); }}><NavigationIcon name="sheet" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Alterações contratuais</span><small className="sidebar-item-status">Limites 25% / 50%</small></span></button>
                <button className={`sidebar-link ${activeArea === "measurement" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "measurement" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("measurement"); }}><NavigationIcon name="registry" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Medição mensal e IMR</span><small className="sidebar-item-status">Faltas e glosas</small></span></button>
              </div>
            </details>
            <details className="sidebar-menu-group">
              <summary className="sidebar-section-trigger"><span>Configurações</span><span className="sidebar-count">{user?.role === "admin" ? 2 : 1}</span><SidebarChevron /></summary>
              <div className="sidebar-subnav">
                <button className={`sidebar-link ${activeArea === "settings" ? "sidebar-link-active" : ""}`} type="button" aria-current={activeArea === "settings" ? "page" : undefined} onClick={() => { setMobileNavOpen(false); onNavigate("settings"); }}>
                  <NavigationIcon name="settings" /><span className="sidebar-link-copy"><span className="sidebar-link-label">Configurações gerais</span><small className="sidebar-item-status">Órgão, UASG e padrões</small></span>
                </button>
                {user?.role === "admin" && (
                  <button className="sidebar-link" type="button" onClick={() => { setMobileNavOpen(false); setError(""); setPanel("admin"); void run(loadUsers); }}>
                    <NavigationIcon name="users" /><span>Usuários e limites</span>
                  </button>
                )}
              </div>
            </details>
          </nav>
          <div className="sidebar-footer">
            <span className="sidebar-footer-title">{loading ? "Consultando acesso" : user ? user.name : "IA disponível"}</span>
            <span>{loading ? "Aguarde" : user ? user.role === "admin" ? "Administrador" : user.email : "IA liberada · entre para salvar versões"}</span>
            <span className="sidebar-session-note">Rascunho não salvo automaticamente</span>
          </div>
        </aside>

        <div className="app-workspace" id="topo">
          <header className="shell-topbar">
            <div className="shell-topbar-leading">
              <button className="mobile-menu-toggle" type="button" aria-label={mobileNavOpen ? "Fechar menu principal" : "Abrir menu principal"} aria-expanded={mobileNavOpen} aria-controls="app-sidebar" onClick={() => setMobileNavOpen((open) => !open)}>
                <HamburgerIcon close={mobileNavOpen} />
              </button>
              <details className="topbar-product-switcher" ref={productMenuRef}>
                <summary className="topbar-product-trigger" aria-label={`Módulo atual: ${moduleLabel(activeArea)}`}>
                  <ProductGridIcon /><span>{moduleLabel(activeArea)}</span><TopbarChevron />
                </summary>
                <div className="topbar-product-panel">
                  <p>MÓDULOS</p>
                  <button className={`topbar-product-option ${moduleLabel(activeArea) === "Painel" ? "topbar-product-option-active" : ""}`} type="button" aria-current={moduleLabel(activeArea) === "Painel" ? "page" : undefined} onClick={() => { productMenuRef.current?.removeAttribute("open"); onNavigate("dashboard"); }}><NavigationIcon name="dashboard" /><span>Painel inicial</span>{moduleLabel(activeArea) === "Painel" && <small>Atual</small>}</button>
                  <button className={`topbar-product-option ${moduleLabel(activeArea) === "PCFP" ? "topbar-product-option-active" : ""}`} type="button" aria-current={moduleLabel(activeArea) === "PCFP" ? "page" : undefined} onClick={() => { productMenuRef.current?.removeAttribute("open"); onNavigate("pcfp"); }}><ProductGridIcon /><span>PCFP · Licitação</span>{moduleLabel(activeArea) === "PCFP" && <small>Atual</small>}</button>
                  <button className={`topbar-product-option ${moduleLabel(activeArea) === "Recomposição" ? "topbar-product-option-active" : ""}`} type="button" aria-current={moduleLabel(activeArea) === "Recomposição" ? "page" : undefined} onClick={() => { productMenuRef.current?.removeAttribute("open"); onNavigate("repactuation"); }}><NavigationIcon name="recomposition" /><span>Recomposição de custos</span>{moduleLabel(activeArea) === "Recomposição" && <small>Atual</small>}</button>
                  <button className={`topbar-product-option ${moduleLabel(activeArea) === "Apoio contratual" ? "topbar-product-option-active" : ""}`} type="button" aria-current={moduleLabel(activeArea) === "Apoio contratual" ? "page" : undefined} onClick={() => { productMenuRef.current?.removeAttribute("open"); onNavigate("tax-transition"); }}><NavigationIcon name="general" /><span>Apoio contratual</span>{moduleLabel(activeArea) === "Apoio contratual" && <small>Atual</small>}</button>
                </div>
              </details>
              <svg className="topbar-breadcrumb-separator" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 3.5 5 4.5-5 4.5" /></svg>
              <nav className="shell-breadcrumb" aria-label="Localiza\u00e7\u00e3o atual"><span>{breadcrumbSection(activeArea)}</span><svg className="topbar-breadcrumb-separator" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 3.5 5 4.5-5 4.5" /></svg><strong>{areaLabel(activeArea)}</strong></nav>
            </div>
            <div className="shell-topbar-actions">
              <details className="topbar-account-menu" ref={accountMenuRef}>
                <summary className="account-trigger" aria-label={user ? `Menu da conta de ${user.name}` : "Abrir menu de acesso"}>
                  <span className="account-avatar" aria-hidden="true">{user ? user.name.trim().split(/\s+/).length > 1 ? user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() : user.name.trim().slice(0, 2).toUpperCase() : "AC"}</span>
                  <span className="account-trigger-copy"><strong>{loading ? "Verificando" : user?.name ?? "Acesso"}</strong><small>{user ? user.role === "admin" ? "Administrador" : "Usuário" : "Entrar para salvar versões"}</small></span>
                  <TopbarChevron />
                </summary>
                <div className="topbar-account-panel">
                  {user ? <>
                    <button type="button" onClick={openAccountPanel}>Minha conta</button>
                    {user.role === "admin" && <button type="button" onClick={openAdminPanel}>Usuários e limites</button>}
                    <div className="topbar-menu-divider" />
                    <button type="button" onClick={() => { closeAccountMenu(); void signOut(); }}>Sair</button>
                  </> : <button type="button" disabled={loading} onClick={openAccountPanel}>Entrar</button>}
                </div>
              </details>
            </div>
          </header>
          {children}
          <div className="app-shell page-footer-shell">
            <footer className="page-footer">
              <span>PlanilhaGov · ambiente demonstrativo</span>
              <span>Salvamento de versões é explícito · acesso à planilha continua disponível sem login</span>
            </footer>
          </div>
        </div>
      </div>

      {panel && (
        <div className="access-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setPanel(null); }}>
          <section className="access-drawer" role="dialog" aria-modal="true" aria-labelledby="access-title">
            <header className="access-drawer-header">
              <div>
                <p className="eyebrow">PLANILHAGOV · ACESSO</p>
                <h2 id="access-title">{panel === "admin" ? "Usuários e limites" : panel === "account" ? "Minha conta" : "Entrar na conta"}</h2>
              </div>
              <button type="button" className="button button-quiet access-close" onClick={() => setPanel(null)} aria-label="Fechar painel">Fechar</button>
            </header>

            {panel === "login" && !user && (
              <div className="access-panel-content">
                <p className="field-note">Entre para salvar e abrir versões da planilha. As sugestões de IA estão disponíveis sem login. Alterações continuam nesta sessão até você salvar uma versão.</p>
                <form onSubmit={signIn}>
                  <label className="field">E-mail<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} autoFocus /></label>
                  <label className="field">Senha<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                  <button className="button button-primary" disabled={busy} type="submit">{busy ? "Entrando..." : "Entrar"}</button>
                </form>
                <p className="field-note">Entrar não salva alterações automaticamente. Use Planilhas salvas para guardar ou abrir uma versão na sua conta.</p>
              </div>
            )}

            {panel === "account" && user && (
              <div className="access-panel-content">
                <dl className="account-details"><div><dt>Nome</dt><dd>{user.name}</dd></div><div><dt>E-mail</dt><dd>{user.email}</dd></div><div><dt>Perfil</dt><dd>{user.role === "admin" ? "Administrador" : "Usuário de pesquisa"}</dd></div></dl>
                <p className="field-note">A conta permite salvar e abrir versões da planilha. Alterações só ficam no banco quando você salva uma versão; o restante permanece nesta sessão do navegador.</p>
                <button className="button button-secondary" type="button" disabled={busy} onClick={() => void signOut()}>Sair</button>
              </div>
            )}

            {panel === "admin" && user?.role === "admin" && (
              <div className="access-panel-content admin-content">
                <p className="field-note">Cadastre usuários e ajuste o limite diário de pesquisas com IA.</p>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    await api("/api/auth/admin/create-user", { email: adminEmail, password: adminPassword, name: adminName, role: "user" });
                    setAdminPassword(""); setAdminEmail(""); setAdminName(""); setMessage("Usuário cadastrado."); await loadUsers();
                  });
                }}>
                  <h3>Novo usuário</h3>
                  <label className="field">Nome<input required value={adminName} onChange={(event) => setAdminName(event.target.value)} /></label>
                  <label className="field">E-mail<input required type="email" value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} /></label>
                  <label className="field">Senha inicial · mínimo 12 caracteres<input required type="password" minLength={12} value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} /></label>
                  <button className="button button-primary" disabled={busy}>Cadastrar usuário</button>
                </form>
                <div className="admin-user-list">
                  <div className="admin-section-heading"><h3>Usuários cadastrados</h3><button className="button button-secondary" type="button" disabled={busy} onClick={() => void run(loadUsers)}>Atualizar lista</button></div>
                  {users.length === 0 ? <p className="field-note">Carregue a lista para consultar usuários e definir limites.</p> : (
                    <>
                      <label className="field">Usuário<select value={selectedUser} onChange={(event) => setSelectedUser(event.target.value)}><option value="">Selecione</option>{users.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.email}</option>)}</select></label>
                      {selectedUser && <>
                        <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await api("/api/ai/limit", { userId: selectedUser, limit: Number(limit) }); setMessage("Limite diário atualizado."); }); }}>
                          <label className="field">Consultas por dia<input type="number" min="0" max="10000" required value={limit} onChange={(event) => setLimit(event.target.value)} /></label>
                          <button className="button button-secondary" disabled={busy}>Salvar limite</button>
                        </form>
                        <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await api("/api/auth/admin/set-user-password", { userId: selectedUser, newPassword: resetPassword }); await api("/api/auth/admin/revoke-user-sessions", { userId: selectedUser }); setResetPassword(""); setMessage("Senha redefinida e sessões encerradas."); }); }}>
                          <label className="field">Redefinir senha · mínimo 12 caracteres<input type="password" minLength={12} required value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} /></label>
                          <button className="button button-secondary" disabled={busy}>Redefinir senha</button>
                        </form>
                      </>}
                    </>
                  )}
                </div>
              </div>
            )}

            {error && <p className="field-error access-feedback" role="alert">{error}</p>}
            {message && <p className="field-note access-feedback" role="status">{message}</p>}
          </section>
        </div>
      )}
    </AccessContext.Provider>
  );
}
