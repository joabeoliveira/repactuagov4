"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_ORG_SETTINGS,
  sanitizeOrgSettings,
  saveOrgSettings,
  type OrgSettings,
} from "./org-settings";
import "./settings-panel.css";

export interface SettingsPanelProps {
  settings: OrgSettings;
  onChange: (next: OrgSettings) => void;
  onApplyToPlan: (settings: OrgSettings) => void;
}

type FeedbackState = {
  tone: "success" | "info";
  message: string;
} | null;

export function SettingsPanel({ settings, onChange, onApplyToPlan }: SettingsPanelProps) {
  const [organizationName, setOrganizationName] = useState(settings.organizationName);
  const [uasg, setUasg] = useState(settings.uasg);
  const [defaultMunicipality, setDefaultMunicipality] = useState(settings.defaultMunicipality);
  const [defaultIssPercent, setDefaultIssPercent] = useState(settings.defaultIssPercent);
  const [defaultDurationMonths, setDefaultDurationMonths] = useState(String(settings.defaultDurationMonths));
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  useEffect(() => {
    setOrganizationName(settings.organizationName);
    setUasg(settings.uasg);
    setDefaultMunicipality(settings.defaultMunicipality);
    setDefaultIssPercent(settings.defaultIssPercent);
    setDefaultDurationMonths(String(settings.defaultDurationMonths));
  }, [settings]);

  function buildSanitizedSettings(): OrgSettings {
    return sanitizeOrgSettings({
      organizationName,
      uasg,
      defaultMunicipality,
      defaultIssPercent,
      defaultDurationMonths,
    });
  }

  function syncDraftFields(next: OrgSettings) {
    setOrganizationName(next.organizationName);
    setUasg(next.uasg);
    setDefaultMunicipality(next.defaultMunicipality);
    setDefaultIssPercent(next.defaultIssPercent);
    setDefaultDurationMonths(String(next.defaultDurationMonths));
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sanitized = buildSanitizedSettings();
    saveOrgSettings(sanitized);
    syncDraftFields(sanitized);
    onChange(sanitized);
    setFeedback({
      tone: "success",
      message: "Preferências salvas neste navegador e prontas para uso nas exportações.",
    });
  }

  function handleApplyToPlan() {
    const sanitized = buildSanitizedSettings();
    saveOrgSettings(sanitized);
    syncDraftFields(sanitized);
    onChange(sanitized);
    onApplyToPlan(sanitized);
    setFeedback({
      tone: "info",
      message: "Município, alíquota de ISS e vigência padrão aplicados à planilha em edição.",
    });
  }

  function handleReset() {
    const defaults = { ...DEFAULT_ORG_SETTINGS };
    saveOrgSettings(defaults);
    syncDraftFields(defaults);
    onChange(defaults);
    setFeedback({
      tone: "info",
      message: "Configurações restauradas para os valores padrão.",
    });
  }

  return (
    <main className="app-shell contract-tools-page">
      <section className="intro">
        <p className="eyebrow">CONFIGURAÇÕES</p>
        <h1>Configurações gerais</h1>
        <p>
          Configure a identificação do órgão e os parâmetros padrão de contratação para agilizar o preenchimento das
          planilhas e padronizar as exportações.
        </p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">i</span>
        <p>
          <strong>Preferências locais do navegador.</strong> Estes dados ficam salvos neste dispositivo para facilitar
          o preenchimento e o cabeçalho das exportações, sem substituir os parâmetros oficiais de cada edital ou CCT.
        </p>
      </div>

      <section className="panel contract-tool-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">IDENTIFICAÇÃO E PARÂMETROS</p>
            <h2>Órgão e padrões da planilha</h2>
          </div>
          <span className="draft-tag">Armazenamento local</span>
        </div>

        <form className="settings-form" onSubmit={handleSave} noValidate>
          <fieldset className="form-section">
            <legend>Identificação do órgão</legend>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="settings-org-name">Nome do órgão ou entidade</label>
                <input
                  id="settings-org-name"
                  name="organizationName"
                  type="text"
                  maxLength={160}
                  value={organizationName}
                  onChange={(event) => setOrganizationName(event.target.value)}
                  placeholder="Ex.: Ministério da Gestão e da Inovação"
                  aria-describedby="settings-org-name-hint"
                />
                <span id="settings-org-name-hint" className="field-hint">
                  Enviado automaticamente no cabeçalho das exportações Excel e PDF.
                </span>
              </div>

              <div className="field">
                <label htmlFor="settings-uasg">Código UASG</label>
                <input
                  id="settings-uasg"
                  name="uasg"
                  type="text"
                  maxLength={20}
                  value={uasg}
                  onChange={(event) => setUasg(event.target.value)}
                  placeholder="Ex.: 170010"
                  aria-describedby="settings-uasg-hint"
                />
                <span id="settings-uasg-hint" className="field-hint">
                  Código da unidade administrativa de serviços gerais para identificação nos relatórios.
                </span>
              </div>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Parâmetros padrão de contratação</legend>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="settings-municipality">Município padrão</label>
                <input
                  id="settings-municipality"
                  name="defaultMunicipality"
                  type="text"
                  maxLength={100}
                  value={defaultMunicipality}
                  onChange={(event) => setDefaultMunicipality(event.target.value)}
                  placeholder="Ex.: Brasília/DF"
                  aria-describedby="settings-municipality-hint"
                />
                <span id="settings-municipality-hint" className="field-hint">
                  Aplicado ao município da planilha quando você acionar a opção de aplicar à planilha atual.
                </span>
              </div>

              <div className="field">
                <label htmlFor="settings-iss">Alíquota de ISS padrão (%)</label>
                <input
                  id="settings-iss"
                  name="defaultIssPercent"
                  type="text"
                  inputMode="decimal"
                  value={defaultIssPercent}
                  onChange={(event) => setDefaultIssPercent(event.target.value)}
                  placeholder="Ex.: 5.00"
                  aria-describedby="settings-iss-hint"
                />
                <span id="settings-iss-hint" className="field-hint">
                  Percentual entre 0% e 10% (padrão 5,00%). Aceita ponto ou vírgula.
                </span>
              </div>

              <div className="field">
                <label htmlFor="settings-duration">Vigência padrão (meses)</label>
                <input
                  id="settings-duration"
                  name="defaultDurationMonths"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  value={defaultDurationMonths}
                  onChange={(event) => setDefaultDurationMonths(event.target.value)}
                  placeholder="12"
                  aria-describedby="settings-duration-hint"
                />
                <span id="settings-duration-hint" className="field-hint">
                  Prazo inicial do contrato entre 1 e 120 meses (padrão 12 meses).
                </span>
              </div>
            </div>
          </fieldset>

          {feedback ? (
            <p
              className={`settings-feedback${feedback.tone === "info" ? " settings-feedback-info" : ""}`}
              role="status"
              aria-live="polite"
            >
              {feedback.message}
            </p>
          ) : null}

          <div className="panel-actions settings-actions">
            <button type="submit" className="button button-primary">
              Salvar preferências
            </button>
            <button type="button" className="button button-secondary" onClick={handleApplyToPlan}>
              Aplicar à planilha atual
            </button>
            <button type="button" className="button button-secondary" onClick={handleReset}>
              Restaurar padrão
            </button>
          </div>
        </form>
      </section>

      <section className="panel contract-tool-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">AMBIENTE E INTEGRAÇÃO</p>
            <h2>Status do ambiente</h2>
          </div>
        </div>

        <div className="settings-status-grid">
          <div className="settings-status-item">
            <span className="settings-status-badge settings-status-badge-active">Ativo nas exportações</span>
            <h3>Cabeçalho institucional em Excel e PDF</h3>
            <p>
              O nome do órgão e o código UASG salvos acima são enviados automaticamente no cabeçalho das exportações em
              Excel (.xlsx) e PDF geradas nesta sessão.
            </p>
          </div>

          <div className="settings-status-item">
            <span className="settings-status-badge settings-status-badge-info">Requer PostgreSQL</span>
            <h3>Salvamento de versões e catálogo compartilhado</h3>
            <p>
              O histórico imutável de versões de planilhas, as contas de acesso e o catálogo compartilhado de CCT
              exigem banco de dados PostgreSQL configurado no servidor.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
