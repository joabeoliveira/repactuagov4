"use client";

import { useState } from "react";
import "./login.css";

function BrandMark() {
  return (
    <span className="login-brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 20h16M6 17V9m4 8V9m4 8V9m4 8V9M3 7l9-4 9 4v1H3V7Z" />
      </svg>
    </span>
  );
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className={`login-brand ${light ? "login-brand-light" : ""}`}>
      <BrandMark />
      <span className="login-brand-text">
        <span className="login-brand-name">RepactuaGov</span>
        <span className="login-brand-sub">Planilha de custos e formação de preços</span>
      </span>
    </div>
  );
}

const STATUS_MESSAGES: Record<number, string> = {
  403: "Você não tem permissão para acessar este ambiente.",
  429: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  503: "Serviço de autenticação temporariamente indisponível. Verifique o banco de dados.",
};

export function LoginScreen({ initialNotice }: { initialNotice?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(initialNotice ?? "");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Informe um e-mail válido.");
      return;
    }
    if (!password) {
      setError("Informe a senha.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password, rememberMe }),
      });

      if (response.ok) {
        window.location.assign("/");
        return;
      }

      const payload: unknown = await response.json().catch(() => null);
      const serverMessage =
        payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : undefined;

      setError(STATUS_MESSAGES[response.status] ?? serverMessage ?? "E-mail ou senha inválidos.");
    } catch {
      setError("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <section className="login-hero" aria-label="Sobre o sistema">
          <div className="login-hero-dots" aria-hidden="true" />
          <div className="login-hero-glow" aria-hidden="true" />
          <div className="login-hero-body">
            <Brand />
            <div className="login-hero-copy">
              <p className="login-hero-title">
                Especializado na elaboração e gestão de planilhas de custos.
              </p>
              <p className="login-hero-desc">
                Simplifique e acelere a formação de preços, simulações de repactuação, reajuste e análise de propostas em conformidade com a Lei nº 14.133/2021 e a IN SEGES nº 5/2017.
              </p>
            </div>
          </div>
          <ul className="login-hero-seals">
            <li>
              <svg className="login-seal-shield" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              Ambiente seguro
            </li>
            <li>
              <svg className="login-seal-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              Conformidade com a NLLC
            </li>
          </ul>
        </section>

        <div className="login-form-pane">
          <div className="login-mobile-brand">
            <Brand light />
          </div>

          <header className="login-header">
            <h1>Acesso ao painel</h1>
            <p>Insira suas credenciais para gerenciar suas planilhas e processos.</p>
          </header>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="login-alert" role="alert">
                {error}
              </div>
            )}

            <div className="login-field">
              <label htmlFor="login-email">E-mail</label>
              <div className="login-input-wrap">
                <svg className="login-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="usuario@orgao.gov.br"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
            </div>

            <div className="login-field">
              <div className="login-field-label-row">
                <label htmlFor="login-password">Senha</label>
              </div>
              <div className="login-input-wrap">
                <svg className="login-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="login-toggle-password"
                  aria-label="Mostrar os caracteres digitados"
                  aria-pressed={showPassword}
                  title={showPassword ? "Ocultar" : "Mostrar"}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <path d="m1 1 22 22" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <label className="login-remember">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
              />
              Manter conectado neste dispositivo
            </label>

            <button className="button button-primary login-submit" type="submit" disabled={submitting}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <path d="m10 17 5-5-5-5" />
                <path d="M15 12H3" />
              </svg>
              {submitting ? "Entrando…" : "Entrar no sistema"}
            </button>
          </form>

          <p className="login-footer-note">
            Acesso restrito a servidores autorizados. Caso não possua credenciais, solicite o cadastro ao administrador do órgão.
          </p>
        </div>
      </div>
    </main>
  );
}
