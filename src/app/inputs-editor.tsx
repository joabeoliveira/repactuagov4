"use client";

import type { CalculationInput, ContractResult, InputItem } from "@/engine/types";

type Props = {
  input: CalculationInput;
  contractResult?: ContractResult;
  onChange: (items: InputItem[]) => void;
  onBack: () => void;
  onNext: () => void;
  formatCurrency: (value: string) => string;
};

const categories = [
  ["UNIFORMES_EPI", "Uniformes e EPIs"],
  ["MATERIAIS", "Materiais de consumo"],
  ["EQUIPAMENTOS", "Equipamentos e depreciação"],
] as const;

export function InputsEditor({ input, contractResult, onChange, onBack, onNext, formatCurrency }: Props) {
  const items = input.globalInputs;

  function update(index: number, patch: Partial<InputItem>) {
    onChange(items.map((item, current) => current === index ? { ...item, ...patch } : item));
  }

  function add() {
    let number = items.length + 1;
    while (items.some((item) => item.id === `insumo-${number}`)) number++;
    onChange([...items, {
      id: `insumo-${number}`, label: "", category: "UNIFORMES_EPI", allocation: "EMPLOYEE",
      postId: input.posts[0]?.id, eligiblePostIds: [], quantity: "1", unitValue: "0",
      residualValue: "0", usefulLifeMonths: "12", priceSource: "", researchedAt: "", allocationReason: "",
    }]);
  }

  function remove(index: number) {
    if (window.confirm("Remover este insumo? Os dados preenchidos nele serão perdidos.")) {
      onChange(items.filter((_, current) => current !== index));
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">PASSO 3 DE 4</p>
          <h2>Insumos, uniformes e equipamentos</h2>
        </div>
        <button className="button button-primary" type="button" onClick={add}>＋ Adicionar insumo</button>
      </div>
      <p className="section-lead">
        Informe a quantidade para a modalidade escolhida. O custo mensal é calculado por quantidade ×
        (valor unitário − valor residual) ÷ vida útil. Confirme os critérios no edital.
      </p>
      {items.length === 0 ? (
        <p className="empty-inputs">Nenhum insumo cadastrado. Adicione um item para compor o Módulo 5; é possível continuar sem insumos.</p>
      ) : (
        <div className="posts-list">
          {items.map((item, index) => {
            const id = item.id ?? `item-${index}`;
            const allocation = item.allocation ?? (item.postId ? "EMPLOYEE" : "GLOBAL");
            const invalid = (value: string, positive = false) => value.trim() === "" || !Number.isFinite(Number(value)) || (positive ? Number(value) <= 0 : Number(value) < 0);
            const noEligiblePosts = allocation === "GLOBAL" && !(item.eligiblePostIds ?? []).some((postId) => input.posts.some((post) => post.id === postId && Number(post.quantity) * Number(post.coverageFactor) > 0));
            const noPost = allocation !== "GLOBAL" && !input.posts.some((post) => post.id === item.postId);
            const entries = contractResult?.posts.flatMap((post) => {
              const row = post.contractModules?.find((module) => module.code === "M5")?.rubrics.find((rubric) => rubric.code === `M5_${item.code ?? item.id ?? 0}`);
              return row ? [{ post, row }] : [];
            }) ?? [];
            return (
              <article className="post-card input-card" key={id}>
                <div className="post-card-heading">
                  <div className="post-number">{String(index + 1).padStart(2, "0")}</div>
                  <div className="post-heading-title">
                    <p className="eyebrow">INSUMO {index + 1}</p>
                    <h3>{item.label || "Novo insumo"}</h3>
                  </div>
                  <button className="button button-danger" type="button" onClick={() => remove(index)} aria-label={`Remover insumo ${item.label || index + 1}`}>Remover</button>
                </div>
                <div className="input-card-content">
                  <div className="form-grid">
                    <InputField id={`${id}-label`} label="Descrição">
                      <input id={`${id}-label`} value={item.label ?? ""} placeholder="Ex.: Luvas de proteção" onChange={(event) => update(index, { label: event.target.value })} />
                    </InputField>
                    <InputField id={`${id}-category`} label="Categoria">
                      <select id={`${id}-category`} value={item.category ?? "UNIFORMES_EPI"} onChange={(event) => update(index, { category: event.target.value })}>
                        {categories.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                      </select>
                    </InputField>
                    <InputField id={`${id}-allocation`} label="Modalidade de alocação">
                      <select id={`${id}-allocation`} value={allocation} aria-describedby={`${id}-allocation-hint`} onChange={(event) => {
                        const value = event.target.value;
                        if (value === "EMPLOYEE" || value === "POST" || value === "GLOBAL") update(index, { allocation: value });
                      }}>
                        <option value="EMPLOYEE">Por empregado</option>
                        <option value="POST">Por posto</option>
                        <option value="GLOBAL">Global · rateio por empregados elegíveis</option>
                      </select>
                      <small className="field-hint" id={`${id}-allocation-hint`}>
                        {allocation === "EMPLOYEE" ? "Multiplicado pela quantidade de postos e pelo fator de cobertura." : allocation === "POST" ? "Multiplicado apenas pela quantidade de postos." : "O valor total mensal é dividido proporcionalmente entre os postos selecionados."}
                      </small>
                    </InputField>
                    {allocation !== "GLOBAL" && (
                      <InputField id={`${id}-post`} label="Posto vinculado">
                        <select id={`${id}-post`} value={item.postId ?? ""} aria-invalid={noPost} aria-describedby={noPost ? `${id}-post-error` : undefined} onChange={(event) => update(index, { postId: event.target.value })}>
                          <option value="">Selecione um posto</option>
                          {input.posts.map((post) => <option value={post.id} key={post.id}>{post.code} · {post.role || "Sem função"}</option>)}
                        </select>
                        {noPost && <small id={`${id}-post-error`} className="field-error">Selecione um posto válido.</small>}
                      </InputField>
                    )}
                    <InputField id={`${id}-quantity`} label="Quantidade">
                      <input id={`${id}-quantity`} type="number" min="0" step="0.01" value={item.quantity} aria-invalid={invalid(item.quantity)} aria-describedby={invalid(item.quantity) ? `${id}-quantity-error` : undefined} onChange={(event) => update(index, { quantity: event.target.value })} />
                      {invalid(item.quantity) && <small id={`${id}-quantity-error`} className="field-error">Informe uma quantidade não negativa.</small>}
                    </InputField>
                    <InputField id={`${id}-unit`} label="Valor unitário (R$)">
                      <input id={`${id}-unit`} type="number" min="0" step="0.01" value={item.unitValue} aria-invalid={invalid(item.unitValue)} aria-describedby={invalid(item.unitValue) ? `${id}-unit-error` : undefined} onChange={(event) => update(index, { unitValue: event.target.value })} />
                      {invalid(item.unitValue) && <small id={`${id}-unit-error`} className="field-error">Informe um valor não negativo.</small>}
                    </InputField>
                    <InputField id={`${id}-residual`} label="Valor residual por unidade (R$)">
                      <input id={`${id}-residual`} type="number" min="0" step="0.01" value={item.residualValue} aria-invalid={invalid(item.residualValue)} aria-describedby={invalid(item.residualValue) ? `${id}-residual-error` : undefined} onChange={(event) => update(index, { residualValue: event.target.value })} />
                      {invalid(item.residualValue) && <small id={`${id}-residual-error`} className="field-error">Informe um valor não negativo.</small>}
                    </InputField>
                    <InputField id={`${id}-life`} label="Vida útil (meses)">
                      <input id={`${id}-life`} type="number" min="0.01" step="0.01" value={item.usefulLifeMonths} aria-invalid={invalid(item.usefulLifeMonths, true)} aria-describedby={invalid(item.usefulLifeMonths, true) ? `${id}-life-error` : undefined} onChange={(event) => update(index, { usefulLifeMonths: event.target.value })} />
                      {invalid(item.usefulLifeMonths, true) && <small id={`${id}-life-error`} className="field-error">Informe uma vida útil maior que zero.</small>}
                    </InputField>
                    <InputField id={`${id}-source`} label="Fonte da pesquisa de preços">
                      <input id={`${id}-source`} value={item.priceSource ?? ""} onChange={(event) => update(index, { priceSource: event.target.value })} />
                    </InputField>
                    <InputField id={`${id}-date`} label="Data da pesquisa">
                      <input id={`${id}-date`} type="date" value={item.researchedAt ?? ""} onChange={(event) => update(index, { researchedAt: event.target.value })} />
                    </InputField>
                    <InputField id={`${id}-reason`} label="Fundamento da alocação">
                      <input id={`${id}-reason`} value={item.allocationReason ?? ""} placeholder="Ex.: termo de referência" onChange={(event) => update(index, { allocationReason: event.target.value })} />
                    </InputField>
                  </div>
                  {allocation === "GLOBAL" && (
                    <fieldset className="allocation-posts" aria-describedby={noEligiblePosts ? `${id}-eligible-error` : undefined}>
                      <legend>Postos elegíveis ao rateio</legend>
                      <p className="field-note">Selecione ao menos um. O peso de cada posto é sua quantidade multiplicada pelo fator de cobertura; nenhuma categoria é excluída automaticamente.</p>
                      {noEligiblePosts && <p id={`${id}-eligible-error`} className="field-error">Selecione posto com quantidade de empregados elegíveis maior que zero.</p>}
                      {input.posts.map((post) => (
                        <label className="toggle-field" key={post.id}>
                          <input type="checkbox" checked={(item.eligiblePostIds ?? []).includes(post.id)} onChange={(event) => {
                            const selected = item.eligiblePostIds ?? [];
                            update(index, { eligiblePostIds: event.target.checked ? [...selected, post.id] : selected.filter((postId) => postId !== post.id) });
                          }} />
                          <span>{post.code} · {post.role || "Sem função"} ({post.quantity} × {post.coverageFactor})</span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {contractResult && (
                    <details className="allocation-result">
                      <summary>Memória de alocação mensal por posto</summary>
                      {entries.length ? entries.map(({ post, row }) => <p key={post.postId}>{post.code}: <strong>{formatCurrency(row.value)}</strong></p>) : <p>Este item não possui valor alocado.</p>}
                      <p className="field-note">Valores antes de custos indiretos, lucro e tributos. Centavos do rateio são distribuídos proporcionalmente entre os postos.</p>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <div className="panel-actions">
        <button className="button button-secondary" type="button" onClick={onBack}>← Voltar aos postos</button>
        <button className="button button-secondary" type="button" onClick={onNext}>Continuar para auditoria →</button>
      </div>
    </section>
  );
}

function InputField({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{children}</div>;
}
