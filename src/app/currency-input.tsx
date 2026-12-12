"use client";

import { useState } from "react";
import { Decimal } from "../../dist/src/engine/index.js";

export function formatCurrency(value: string): string {
  const [whole = "0", cents = "00"] = new Decimal(value).toFixed(2).split(".");
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cents}`;
}

export function currencyFromDigits(digits: string): string {
  const padded = digits.replace(/^0+/, "").padStart(3, "0");
  return `${padded.slice(0, -2)}.${padded.slice(-2)}`;
}

export function parsePastedCurrency(text: string): string | null {
  const value = text.trim().replace(/^R\$\s*/, "");
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(value)) return null;
  const [whole = "0", fraction = ""] = value.split(",");
  return `${whole.replace(/\./g, "").replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

export function CurrencyInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const [error, setError] = useState(false);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <>
      <input
        id={id}
        className="currency-input"
        type="text"
        inputMode="numeric"
        value={formatCurrency(value)}
        aria-invalid={error}
        aria-describedby={`${hintId}${error ? ` ${errorId}` : ""}`}
        onKeyDown={(event) => {
          const element = event.currentTarget;
          const start = element.selectionStart;
          const end = element.selectionEnd;
          if (start === null || start !== end) return;
          if (event.key === "Backspace" && /[.,]/.test(element.value[start - 1] ?? "")) {
            element.setSelectionRange(start - 2, start);
          } else if (event.key === "Delete" && /[.,]/.test(element.value[start] ?? "")) {
            element.setSelectionRange(start, start + 2);
          }
        }}
        onChange={(event) => {
          const element = event.currentTarget;
          const text = element.value;
          if (!/^(?:R\$\s*)?[\d.,]*$/.test(text)) {
            setError(true);
            return;
          }
          const digitsAfterCursor = text.slice(element.selectionStart ?? text.length).replace(/\D/g, "").length;
          const next = currencyFromDigits(text.replace(/\D/g, ""));
          setError(false);
          onChange(next);
          requestAnimationFrame(() => {
            if (!element.isConnected) return;
            let position = element.value.length;
            let remaining = digitsAfterCursor;
            while (remaining > 0 && position > 0) {
              position--;
              if (/\d/.test(element.value[position] ?? "")) remaining--;
            }
            element.setSelectionRange(position, position);
          });
        }}
        onPaste={(event) => {
          event.preventDefault();
          const next = parsePastedCurrency(event.clipboardData.getData("text"));
          if (next === null) {
            setError(true);
            return;
          }
          setError(false);
          onChange(next);
        }}
      />
      <small id={hintId} className="field-hint">Digite os números incluindo os centavos. Ex.: 12345 = R$ 123,45.</small>
      {error && <small id={errorId} className="field-error">Informe um valor não negativo em reais, com até duas casas decimais. Ex.: 1.234,56.</small>}
    </>
  );
}
