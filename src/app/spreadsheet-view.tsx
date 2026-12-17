"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { CalculationInput, CalculationResult, PostInput } from "@/engine/types";
import {
  applyCellEdit,
  buildSpreadsheetGrid,
  cellAddress,
  SPREADSHEET_SCHEDULES,
} from "./spreadsheet-model";
import type { SpreadsheetCell, SpreadsheetRow } from "./spreadsheet-model";
import "./spreadsheet-view.css";

export interface SpreadsheetViewProps {
  input: CalculationInput;
  result: CalculationResult;
  onChange: (updater: (current: CalculationInput) => CalculationInput) => void;
  formatCurrency: (value: string) => string;
  manuallyAdjustedCoverage?: Set<string>;
  onCoverageManuallyAdjusted?: (postId: string) => void;
}

interface CellCoord {
  rowIndex: number;
  colIndex: number;
}

interface EditingState {
  rowIndex: number;
  colIndex: number;
  draft: string;
}

function createSpreadsheetPost(id: string, index: number): PostInput {
  return {
    id,
    code: `POST-${index + 1}`,
    role: "",
    quantity: "1",
    schedule: "44H_SEG_SAB",
    coverageFactor: "1",
    salaryBase: "0",
    allowances: {
      insalubrityRate: "0",
      dangerRate: "0",
      nightRate: "0",
    },
    benefits: {
      transportFare: "0",
      transportTripsPerDay: "2",
      foodAllowance: "0",
      employeeCoparticipation: "0",
    },
    replacement: {
      vacationSubstitute: false,
      intradaySubstitute: false,
    },
    inputs: [],
  };
}

export function SpreadsheetView({
  input,
  result,
  onChange,
  formatCurrency,
  manuallyAdjustedCoverage,
  onCoverageManuallyAdjusted,
}: SpreadsheetViewProps) {
  const grid = useMemo(
    () => buildSpreadsheetGrid(input, result, formatCurrency),
    [input, result, formatCurrency],
  );

  const [selected, setSelected] = useState<CellCoord>({ rowIndex: 1, colIndex: 2 });
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const cellRefs = useRef<Map<string, HTMLTableCellElement>>(new Map());

  const maxRowIndex = Math.max(0, grid.rows.length - 1);
  const minDataColIndex = 2;
  const maxColIndex = Math.max(minDataColIndex, grid.columns.length - 1);

  const clampedSelected: CellCoord = {
    rowIndex: Math.min(Math.max(0, selected.rowIndex), maxRowIndex),
    colIndex: Math.min(Math.max(minDataColIndex, selected.colIndex), maxColIndex),
  };

  const selectedRow: SpreadsheetRow | undefined = grid.rows[clampedSelected.rowIndex];
  const selectedCell: SpreadsheetCell | undefined = selectedRow?.cells.find(
    (cell) => cell.colIndex === clampedSelected.colIndex,
  );
  const selectedColumn = grid.columns[clampedSelected.colIndex];
  const selectedAddress = cellAddress(clampedSelected.rowIndex, clampedSelected.colIndex);

  const focusCellElement = useCallback((coord: CellCoord) => {
    requestAnimationFrame(() => {
      const el = cellRefs.current.get(`${coord.rowIndex}:${coord.colIndex}`);
      el?.focus();
    });
  }, []);

  const moveSelection = useCallback(
    (deltaRow: number, deltaCol: number) => {
      const next: CellCoord = {
        rowIndex: Math.min(Math.max(0, clampedSelected.rowIndex + deltaRow), maxRowIndex),
        colIndex: Math.min(Math.max(minDataColIndex, clampedSelected.colIndex + deltaCol), maxColIndex),
      };
      setSelected(next);
      setInlineError(null);
      focusCellElement(next);
    },
    [clampedSelected.colIndex, clampedSelected.rowIndex, focusCellElement, maxColIndex, maxRowIndex],
  );

  const commitEdit = useCallback(
    (rowIndex: number, colIndex: number, draftValue: string, nextMove?: { dRow: number; dCol: number }) => {
      const row = grid.rows[rowIndex];
      const cell = row?.cells.find((item) => item.colIndex === colIndex);
      if (!cell || !cell.editable || cell.postIndex === undefined || !cell.fieldKey) {
        setEditing(null);
        return true;
      }

      const outcome = applyCellEdit(
        input,
        cell.postIndex,
        cell.fieldKey,
        draftValue,
        manuallyAdjustedCoverage,
      );

      if (!outcome.ok) {
        setInlineError(outcome.error);
        return false;
      }

      setInlineError(null);
      setEditing(null);
      if (outcome.markCoverageAdjusted) {
        onCoverageManuallyAdjusted?.(outcome.markCoverageAdjusted);
      }
      onChange(() => outcome.nextInput);

      if (nextMove) {
        moveSelection(nextMove.dRow, nextMove.dCol);
      } else {
        focusCellElement({ rowIndex, colIndex });
      }
      return true;
    },
    [focusCellElement, grid.rows, input, manuallyAdjustedCoverage, moveSelection, onChange, onCoverageManuallyAdjusted],
  );

  const toggleBooleanCell = useCallback(
    (rowIndex: number, colIndex: number, cell: SpreadsheetCell) => {
      if (!cell.editable || cell.postIndex === undefined || !cell.fieldKey) return;
      const nextBool = cell.rawValue === "true" ? "false" : "true";
      const outcome = applyCellEdit(
        input,
        cell.postIndex,
        cell.fieldKey,
        nextBool,
        manuallyAdjustedCoverage,
      );
      if (outcome.ok) {
        setInlineError(null);
        onChange(() => outcome.nextInput);
      }
    },
    [input, manuallyAdjustedCoverage, onChange],
  );

  const startEditing = useCallback(
    (rowIndex: number, colIndex: number, cell: SpreadsheetCell, initialDraft?: string) => {
      if (!cell.editable) return;
      if (cell.kind === "boolean") {
        toggleBooleanCell(rowIndex, colIndex, cell);
        return;
      }
      setInlineError(null);
      setSelected({ rowIndex, colIndex });
      setEditing({
        rowIndex,
        colIndex,
        draft: initialDraft !== undefined ? initialDraft : cell.rawValue,
      });
    },
    [toggleBooleanCell],
  );

  const handleCellKeyDown = (
    event: KeyboardEvent<HTMLTableCellElement>,
    rowIndex: number,
    colIndex: number,
    cell: SpreadsheetCell,
  ) => {
    const isThisEditing = editing?.rowIndex === rowIndex && editing?.colIndex === colIndex;
    if (isThisEditing) return;

    switch (event.key) {
      case "ArrowUp":
        event.preventDefault();
        moveSelection(-1, 0);
        break;
      case "ArrowDown":
        event.preventDefault();
        moveSelection(1, 0);
        break;
      case "ArrowLeft":
        event.preventDefault();
        moveSelection(0, -1);
        break;
      case "ArrowRight":
        event.preventDefault();
        moveSelection(0, 1);
        break;
      case "Tab":
        event.preventDefault();
        moveSelection(0, event.shiftKey ? -1 : 1);
        break;
      case "Enter":
      case "F2":
        if (cell.editable) {
          event.preventDefault();
          startEditing(rowIndex, colIndex, cell);
        } else if (event.key === "Enter") {
          event.preventDefault();
          moveSelection(1, 0);
        }
        break;
      case " ":
        if (cell.editable && cell.kind === "boolean") {
          event.preventDefault();
          toggleBooleanCell(rowIndex, colIndex, cell);
        }
        break;
      default:
        if (
          cell.editable &&
          cell.kind !== "boolean" &&
          cell.kind !== "select" &&
          event.key.length === 1 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          event.preventDefault();
          startEditing(rowIndex, colIndex, cell, event.key);
        }
        break;
    }
  };

  const handleEditorKeyDown = (
    event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    rowIndex: number,
    colIndex: number,
    draft: string,
  ) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setEditing(null);
      setInlineError(null);
      focusCellElement({ rowIndex, colIndex });
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      commitEdit(rowIndex, colIndex, draft, { dRow: 1, dCol: 0 });
    } else if (event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      commitEdit(rowIndex, colIndex, draft, { dRow: 0, dCol: event.shiftKey ? -1 : 1 });
    }
  };

  const handleAddPost = () => {
    const newId = `post-${Date.now()}`;
    onChange((current) => ({
      ...current,
      posts: [...current.posts, createSpreadsheetPost(newId, current.posts.length)],
    }));
  };

  const handleDuplicatePost = (postIndex: number) => {
    const source = input.posts[postIndex];
    if (!source) return;
    const duplicateId = `post-${Date.now()}`;
    if (manuallyAdjustedCoverage?.has(source.id)) {
      onCoverageManuallyAdjusted?.(duplicateId);
    }
    onChange((current) => {
      const origin = current.posts[postIndex];
      if (!origin) return current;
      const duplicate: PostInput = {
        ...origin,
        id: duplicateId,
        code: `${origin.code}-CÓPIA`,
        allowances: { ...origin.allowances },
        benefits: { ...origin.benefits },
        replacement: { ...origin.replacement },
        inputs: origin.inputs?.map((item) => ({ ...item })),
      };
      return { ...current, posts: [...current.posts, duplicate] };
    });
  };

  const handleRemovePost = (postIndex: number) => {
    if (input.posts.length <= 1) return;
    const target = input.posts[postIndex];
    if (!target) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Remover o posto ${target.code || postIndex + 1}? Seus dados e insumos vinculados serão perdidos.`)
    ) {
      return;
    }
    onChange((current) => {
      if (current.posts.length <= 1) return current;
      const removedId = current.posts[postIndex]?.id;
      return {
        ...current,
        posts: current.posts.filter((_, idx) => idx !== postIndex),
        globalInputs: current.globalInputs
          .filter((item) => item.allocation === "GLOBAL" || !item.postId || item.postId !== removedId)
          .map((item) => ({
            ...item,
            eligiblePostIds: item.eligiblePostIds?.filter((id) => id !== removedId),
          })),
      };
    });
  };

  return (
    <section className="sp-shell" aria-label="Modo planilha de custos">
      <div className="sp-toolbar">
        <div className="sp-toolbar-title">
          <p className="sp-eyebrow">MODO PLANILHA · ANEXO VII-D (IN SEGES Nº 5/2017)</p>
          <div className="sp-title-row">
            <h2>Grade editável de custos e formação de preços</h2>
            <span className="sp-badge-demo">DEMO · não homologado</span>
          </div>
        </div>
        <div className="sp-toolbar-actions">
          <button type="button" className="sp-btn sp-btn-primary" onClick={handleAddPost}>
            <span aria-hidden="true">＋</span> Adicionar posto
          </button>
        </div>
      </div>

      <div className="sp-notice" role="note">
        <span className="sp-notice-icon" aria-hidden="true">i</span>
        <p>
          <strong>Valores demonstrativos e não homologados.</strong> Os dados permanecem apenas nesta sessão.
          Células destacadas em azul claro são editáveis: use setas para navegar, <kbd>Enter</kbd> ou <kbd>F2</kbd> para editar e <kbd>Esc</kbd> para cancelar.
        </p>
      </div>

      {result.status === "INVALID" && result.validationErrors.length > 0 && (
        <div className="sp-validation-alert" role="alert">
          <strong>Cálculo temporariamente indisponível: corrija os dados informados.</strong>
          <ul>
            {result.validationErrors.map((err, idx) => (
              <li key={`${err.code}-${idx}`}>{err.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="sp-formula-bar" aria-label="Barra de fórmulas">
        <div className="sp-formula-address" title="Endereço da célula selecionada">
          {selectedAddress}
        </div>
        <div className="sp-formula-fx" aria-hidden="true">fx</div>
        <div className="sp-formula-content">
          <div className="sp-formula-context">
            <span className="sp-formula-label">
              {selectedRow ? `${selectedRow.itemCode} · ${selectedRow.label}` : "Célula"}
              {selectedColumn ? ` — ${selectedColumn.title}` : ""}
            </span>
            {selectedCell?.editable ? (
              <span className="sp-formula-value">
                Valor atual: <strong>{selectedCell.displayValue}</strong>
                {selectedCell.kind === "boolean" && " (pressione Espaço ou Enter para alternar)"}
              </span>
            ) : (
              <span className="sp-formula-memory">
                {selectedCell?.formulaText || "Célula calculada pelo motor"}
                {selectedCell?.baseDisplay && selectedCell.baseDisplay !== "—" ? ` · Base: ${selectedCell.baseDisplay}` : ""}
                {selectedCell?.rateDisplay ? ` · Taxa: ${selectedCell.rateDisplay}` : ""}
                {selectedCell?.legalReferences && selectedCell.legalReferences.length > 0
                  ? ` · Ref.: ${selectedCell.legalReferences.join("; ")}`
                  : ""}
              </span>
            )}
          </div>
          {inlineError && (
            <p className="sp-inline-error" role="alert">
              {inlineError}
            </p>
          )}
        </div>
      </div>

      <div className="sp-grid-scroll">
        <table className="sp-grid" role="grid" aria-label="Planilha de custos e formação de preços">
          <thead>
            <tr className="sp-letters-row" role="row">
              <th scope="col" className="sp-corner sp-sticky-num" aria-label="Número da linha">#</th>
              {grid.columns.map((col) => (
                <th
                  key={`letter-${col.colIndex}`}
                  scope="col"
                  role="columnheader"
                  className={
                    col.kind === "item"
                      ? "sp-letter-cell sp-sticky-col-a"
                      : col.kind === "description"
                        ? "sp-letter-cell sp-sticky-col-b"
                        : "sp-letter-cell"
                  }
                >
                  {col.letter}
                </th>
              ))}
            </tr>
            <tr className="sp-headers-row" role="row">
              <th scope="col" className="sp-rownum-header sp-sticky-num" aria-hidden="true" />
              {grid.columns.map((col) => (
                <th
                  key={`header-${col.colIndex}`}
                  scope="col"
                  role="columnheader"
                  className={
                    col.kind === "item"
                      ? "sp-col-header sp-sticky-col-a"
                      : col.kind === "description"
                        ? "sp-col-header sp-sticky-col-b"
                        : col.kind === "total"
                          ? "sp-col-header sp-col-header-total"
                          : "sp-col-header sp-col-header-post"
                  }
                >
                  <div className="sp-col-header-inner">
                    <div className="sp-col-title-group">
                      <strong>{col.title}</strong>
                      {col.subtitle && <small>{col.subtitle}</small>}
                    </div>
                    {col.kind === "post" && col.postIndex !== undefined && (
                      <div className="sp-col-actions">
                        <button
                          type="button"
                          className="sp-col-btn"
                          onClick={() => handleDuplicatePost(col.postIndex!)}
                          title={`Duplicar ${col.title}`}
                          aria-label={`Duplicar posto ${col.postIndex + 1}`}
                        >
                          Duplicar
                        </button>
                        <button
                          type="button"
                          className="sp-col-btn sp-col-btn-danger"
                          disabled={input.posts.length <= 1}
                          onClick={() => handleRemovePost(col.postIndex!)}
                          title={input.posts.length <= 1 ? "Não é possível remover o último posto" : `Remover ${col.title}`}
                          aria-label={`Remover posto ${col.postIndex + 1}`}
                        >
                          Remover
                        </button>
                      </div>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row, rowIndex) => {
              const rowClass =
                row.kind === "section"
                  ? "sp-row sp-row-section"
                  : row.kind === "subtotal"
                    ? "sp-row sp-row-subtotal"
                    : row.kind === "summary"
                      ? "sp-row sp-row-summary"
                      : "sp-row";

              return (
                <tr key={row.id} className={rowClass} role="row">
                  <th scope="row" role="rowheader" className="sp-rownum sp-sticky-num">
                    {row.rowNumber}
                  </th>
                  <td className="sp-cell-item sp-sticky-col-a" role="gridcell" aria-readonly="true">
                    {row.itemCode}
                  </td>
                  <td className="sp-cell-desc sp-sticky-col-b" role="gridcell" aria-readonly="true">
                    {row.label}
                  </td>
                  {row.cells.map((cell) => {
                    const isSelected =
                      clampedSelected.rowIndex === rowIndex &&
                      clampedSelected.colIndex === cell.colIndex;
                    const isEditing =
                      editing?.rowIndex === rowIndex &&
                      editing?.colIndex === cell.colIndex;
                    const addr = cellAddress(rowIndex, cell.colIndex);

                    const cellClasses = [
                      "sp-cell",
                      cell.editable ? "sp-cell-editable" : "sp-cell-readonly",
                      cell.kind === "computed" || cell.kind === "currency" || cell.kind === "percent" || cell.kind === "number"
                        ? "sp-cell-numeric"
                        : "",
                      cell.isContractTotal ? "sp-cell-total-col" : "",
                      isSelected ? "sp-cell-selected" : "",
                      isEditing && inlineError ? "sp-cell-error" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");

                    return (
                      <td
                        key={`${row.id}-${cell.colIndex}`}
                        ref={(el) => {
                          const key = `${rowIndex}:${cell.colIndex}`;
                          if (el) cellRefs.current.set(key, el);
                          else cellRefs.current.delete(key);
                        }}
                        role="gridcell"
                        tabIndex={isSelected ? 0 : -1}
                        aria-selected={isSelected}
                        aria-readonly={!cell.editable}
                        aria-label={`${addr} · ${row.label} · ${cell.displayValue}`}
                        className={cellClasses}
                        onClick={() => {
                          setSelected({ rowIndex, colIndex: cell.colIndex });
                          setInlineError(null);
                        }}
                        onDoubleClick={() => startEditing(rowIndex, cell.colIndex, cell)}
                        onKeyDown={(event) => handleCellKeyDown(event, rowIndex, cell.colIndex, cell)}
                      >
                        {isEditing && cell.kind === "select" ? (
                          <select
                            autoFocus
                            className="sp-cell-editor"
                            aria-label={row.label}
                            value={editing.draft}
                            onChange={(event) => {
                              const nextVal = event.target.value;
                              commitEdit(rowIndex, cell.colIndex, nextVal);
                            }}
                            onBlur={() => {
                              setEditing(null);
                              focusCellElement({ rowIndex, colIndex: cell.colIndex });
                            }}
                            onKeyDown={(event) => handleEditorKeyDown(event, rowIndex, cell.colIndex, editing.draft)}
                          >
                            {SPREADSHEET_SCHEDULES.map(([val, label]) => (
                              <option key={val} value={val}>
                                {label}
                              </option>
                            ))}
                          </select>
                        ) : isEditing ? (
                          <input
                            autoFocus
                            type="text"
                            className="sp-cell-editor"
                            aria-label={row.label}
                            aria-invalid={Boolean(inlineError)}
                            value={editing.draft}
                            onChange={(event) => {
                              setInlineError(null);
                              setEditing({ rowIndex, colIndex: cell.colIndex, draft: event.target.value });
                            }}
                            onBlur={() => {
                              const ok = commitEdit(rowIndex, cell.colIndex, editing.draft);
                              if (!ok) {
                                setEditing(null);
                              }
                            }}
                            onKeyDown={(event) => handleEditorKeyDown(event, rowIndex, cell.colIndex, editing.draft)}
                          />
                        ) : cell.kind === "boolean" && cell.editable ? (
                          <label className="sp-checkbox-cell" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={cell.rawValue === "true"}
                              aria-label={`${row.label} (${addr})`}
                              onChange={() => toggleBooleanCell(rowIndex, cell.colIndex, cell)}
                            />
                            <span>{cell.displayValue}</span>
                          </label>
                        ) : (
                          <div className="sp-cell-value-wrap">
                            {cell.rateDisplay && (
                              <span className="sp-rate-tag" title="Alíquota aplicada">
                                {cell.rateDisplay}
                              </span>
                            )}
                            <span className="sp-cell-text">{cell.displayValue}</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
