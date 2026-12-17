import { Decimal } from "../../dist/src/engine/index.js";
import type {
  CalculationInput,
  CalculationResult,
  ContractResult,
  ModuleResult,
  PostInput,
  PostResult,
  RubricResult,
} from "@/engine/types";
import { updatePostSchedule } from "./coverage";

export const SPREADSHEET_SCHEDULES: ReadonlyArray<readonly [string, string]> = [
  ["40H_SEG_SEX", "40h · segunda a sexta"],
  ["44H_SEG_SEX", "44h · segunda a sexta"],
  ["44H_SEG_SAB", "44h · segunda a sábado"],
  ["12X36_DIURNO", "12x36 · diurno"],
  ["12X36_NOTURNO", "12x36 · noturno"],
  ["POSTO_24H", "Posto 24h"],
  ["PERSONALIZADA", "Personalizada"],
];

const SCHEDULE_LABELS = new Map<string, string>(SPREADSHEET_SCHEDULES);

const MODULE_META: ReadonlyArray<{ code: string; itemPrefix: string; title: string; subtotalLabel: string }> = [
  { code: "M1", itemPrefix: "1", title: "Módulo 1 · Composição da remuneração", subtotalLabel: "Subtotal Módulo 1" },
  { code: "M2.1", itemPrefix: "2.1", title: "Submódulo 2.1 · 13º salário e férias", subtotalLabel: "Subtotal Submódulo 2.1" },
  { code: "M2.2", itemPrefix: "2.2", title: "Submódulo 2.2 · Encargos sociais", subtotalLabel: "Subtotal Submódulo 2.2" },
  { code: "M2.3", itemPrefix: "2.3", title: "Submódulo 2.3 · Benefícios", subtotalLabel: "Subtotal Submódulo 2.3" },
  { code: "M3", itemPrefix: "3", title: "Módulo 3 · Provisão para rescisão", subtotalLabel: "Subtotal Módulo 3" },
  { code: "M4", itemPrefix: "4", title: "Módulo 4 · Reposição do profissional ausente", subtotalLabel: "Subtotal Módulo 4" },
  { code: "M5", itemPrefix: "5", title: "Módulo 5 · Insumos", subtotalLabel: "Subtotal Módulo 5" },
  { code: "M6", itemPrefix: "6", title: "Módulo 6 · Custos indiretos, lucro e tributos", subtotalLabel: "Subtotal Módulo 6" },
];

export type EditableFieldKey =
  | "role"
  | "schedule"
  | "quantity"
  | "coverageFactor"
  | "salaryBase"
  | "insalubrityRate"
  | "insalubrityBase"
  | "dangerRate"
  | "nightRate"
  | "nightBase"
  | "transportFare"
  | "transportTripsPerDay"
  | "foodAllowance"
  | "employeeCoparticipation"
  | "vacationSubstitute"
  | "intradaySubstitute";

export type SpreadsheetCellKind =
  | "text"
  | "select"
  | "number"
  | "currency"
  | "percent"
  | "boolean"
  | "computed"
  | "readonly";

export interface SpreadsheetCell {
  colIndex: number;
  postId?: string;
  postIndex?: number;
  isContractTotal?: boolean;
  kind: SpreadsheetCellKind;
  editable: boolean;
  fieldKey?: EditableFieldKey;
  rawValue: string;
  displayValue: string;
  rateDisplay?: string;
  formulaText?: string;
  baseDisplay?: string;
  legalReferences?: string[];
}

export type SpreadsheetRowKind = "section" | "input" | "rubric" | "subtotal" | "summary";

export interface SpreadsheetRow {
  id: string;
  rowNumber: number;
  kind: SpreadsheetRowKind;
  itemCode: string;
  label: string;
  moduleCode?: string;
  cells: SpreadsheetCell[];
}

export interface SpreadsheetColumn {
  colIndex: number;
  letter: string;
  kind: "item" | "description" | "post" | "total";
  title: string;
  subtitle?: string;
  postId?: string;
  postIndex?: number;
}

export interface SpreadsheetGrid {
  columns: SpreadsheetColumn[];
  rows: SpreadsheetRow[];
}

export function columnLetter(index: number): string {
  let n = index;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function cellAddress(rowIndex: number, colIndex: number): string {
  return `${columnLetter(colIndex)}${rowIndex + 1}`;
}

export function formatPtBrNumber(value: string): string {
  try {
    const d = new Decimal(value || "0");
    if (!d.isFinite()) return value;
    const [whole = "0", fraction] = d.toFixed().split(".");
    const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return fraction ? `${formattedWhole},${fraction}` : formattedWhole;
  } catch {
    return value;
  }
}

export function formatPtBrPercent(rate: string | undefined, decimals = 2): string {
  if (rate === undefined || rate === "") return "—";
  try {
    const d = new Decimal(rate);
    if (!d.isFinite()) return "—";
    return `${d.times(100).toFixed(decimals).replace(".", ",")}%`;
  } catch {
    return "—";
  }
}

export function formatRateForInput(rate: string | undefined): string {
  if (rate === undefined || rate === "") return "0";
  try {
    const d = new Decimal(rate).times(100);
    if (!d.isFinite()) return "0";
    return d.toDecimalPlaces(4).toFixed().replace(".", ",");
  } catch {
    return "0";
  }
}

export function formatMoneyForInput(value: string | undefined): string {
  if (value === undefined || value === "") return "0,00";
  try {
    const d = new Decimal(value);
    if (!d.isFinite()) return "0,00";
    const [whole = "0", cents = "00"] = d.toFixed(2).split(".");
    return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cents}`;
  } catch {
    return "0,00";
  }
}

export function parsePtBrDecimal(
  raw: string,
  options: { allowZero?: boolean; maxDecimals?: number; label?: string } = {},
): { ok: true; value: string } | { ok: false; error: string } {
  const { allowZero = true, maxDecimals = 4, label = "Valor" } = options;
  const cleaned = raw.trim().replace(/^R\$\s*/i, "").replace(/\s+/g, "");
  if (!cleaned) {
    return { ok: false, error: `${label}: informe um número válido (ex.: 1.234,56).` };
  }
  if (cleaned.startsWith("-")) {
    return { ok: false, error: `${label}: não são permitidos valores negativos.` };
  }
  const pattern = new RegExp(`^(?:\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,\\d{1,${maxDecimals}})?$`);
  if (!pattern.test(cleaned)) {
    return { ok: false, error: `${label}: formato inválido. Use padrão brasileiro (ex.: 1.234,56).` };
  }
  const [whole = "0", fraction = ""] = cleaned.split(",");
  const normalizedWhole = whole.replace(/\./g, "").replace(/^0+(?=\d)/, "") || "0";
  const normalized = fraction ? `${normalizedWhole}.${fraction}` : normalizedWhole;
  const decimal = new Decimal(normalized);
  if (!decimal.isFinite() || decimal.isNegative()) {
    return { ok: false, error: `${label}: informe um valor numérico válido.` };
  }
  if (!allowZero && decimal.lte(0)) {
    return { ok: false, error: `${label}: o valor deve ser maior que zero.` };
  }
  return { ok: true, value: decimal.toFixed() };
}

export function parsePtBrCurrency(raw: string, label = "Valor em reais"): { ok: true; value: string } | { ok: false; error: string } {
  const parsed = parsePtBrDecimal(raw, { allowZero: true, maxDecimals: 2, label });
  if (!parsed.ok) return parsed;
  return { ok: true, value: new Decimal(parsed.value).toFixed(2) };
}

export function parsePtBrPercentToRate(
  raw: string,
  label = "Percentual",
): { ok: true; rate: string; percentDisplay: string } | { ok: false; error: string } {
  const cleaned = raw.trim().replace(/%$/, "").trim();
  const parsed = parsePtBrDecimal(cleaned, { allowZero: true, maxDecimals: 4, label });
  if (!parsed.ok) return parsed;
  const pct = new Decimal(parsed.value);
  if (pct.gt(100)) {
    return { ok: false, error: `${label}: informe um percentual entre 0% e 100%.` };
  }
  return {
    ok: true,
    rate: pct.div(100).toString(),
    percentDisplay: `${pct.toFixed(2).replace(".", ",")}%`,
  };
}

function safeFormatCurrency(formatCurrency: (v: string) => string, value: string | undefined): string {
  if (value === undefined || value === "") return "—";
  try {
    return formatCurrency(value);
  } catch {
    return "—";
  }
}

function findModule(modules: ModuleResult[] | undefined, code: string): ModuleResult | undefined {
  return modules?.find((item) => item.code === code);
}

function findRubric(module: ModuleResult | undefined, code: string): RubricResult | undefined {
  return module?.rubrics.find((item) => item.code === code);
}

function collectModuleRubrics(
  postResults: Array<PostResult | undefined>,
  contract: ContractResult | undefined,
  moduleCode: string,
): Array<{ code: string; label: string }> {
  const seen = new Map<string, string>();
  for (const post of postResults) {
    const mod = findModule(post?.modules, moduleCode);
    if (!mod) continue;
    for (const rubric of mod.rubrics) {
      if (!seen.has(rubric.code)) {
        seen.set(rubric.code, rubric.label);
      }
    }
  }
  const contractMod = findModule(contract?.modules, moduleCode);
  if (contractMod) {
    for (const rubric of contractMod.rubrics) {
      if (!seen.has(rubric.code)) {
        seen.set(rubric.code, rubric.label);
      }
    }
  }
  return [...seen.entries()].map(([code, label]) => ({ code, label }));
}

function postColumnTitle(post: PostInput, index: number): { title: string; subtitle: string } {
  const code = post.code.trim() || `POST-${index + 1}`;
  const role = post.role.trim() || "Sem função";
  return { title: `${code} · ${role}`, subtitle: `Posto ${index + 1}` };
}

export function buildSpreadsheetGrid(
  input: CalculationInput,
  result: CalculationResult,
  formatCurrency: (value: string) => string,
): SpreadsheetGrid {
  const contract = result.contracts[0];
  const postResultsById = new Map((contract?.posts ?? []).map((p) => [p.postId, p]));

  const columns: SpreadsheetColumn[] = [
    { colIndex: 0, letter: columnLetter(0), kind: "item", title: "Item" },
    { colIndex: 1, letter: columnLetter(1), kind: "description", title: "Discriminação / Rubrica" },
    ...input.posts.map((post, index) => {
      const { title, subtitle } = postColumnTitle(post, index);
      return {
        colIndex: 2 + index,
        letter: columnLetter(2 + index),
        kind: "post" as const,
        title,
        subtitle,
        postId: post.id,
        postIndex: index,
      };
    }),
    {
      colIndex: 2 + input.posts.length,
      letter: columnLetter(2 + input.posts.length),
      kind: "total",
      title: "Total do contrato",
      subtitle: `${input.contract.durationMonths} meses`,
    },
  ];

  const totalColIndex = 2 + input.posts.length;
  const rows: SpreadsheetRow[] = [];
  let rowNumber = 1;

  const pushSection = (id: string, itemCode: string, label: string, moduleCode?: string) => {
    const cells: SpreadsheetCell[] = [
      ...input.posts.map((post, index) => ({
        colIndex: 2 + index,
        postId: post.id,
        postIndex: index,
        kind: "readonly" as const,
        editable: false,
        rawValue: "",
        displayValue: "",
      })),
      {
        colIndex: totalColIndex,
        isContractTotal: true,
        kind: "readonly" as const,
        editable: false,
        rawValue: "",
        displayValue: "",
      },
    ];
    rows.push({ id, rowNumber: rowNumber++, kind: "section", itemCode, label, moduleCode, cells });
  };

  const makeReadonlyTotalCell = (
    displayValue: string,
    formulaText?: string,
    rawValue = "",
  ): SpreadsheetCell => ({
    colIndex: totalColIndex,
    isContractTotal: true,
    kind: "readonly",
    editable: false,
    rawValue,
    displayValue,
    formulaText,
  });

  // 1. Bloco Dados do posto (editável)
  pushSection("sec-dados", "D", "Dados do posto (células editáveis)");

  type InputFieldDef = {
    itemCode: string;
    label: string;
    fieldKey: EditableFieldKey;
    kind: SpreadsheetCellKind;
    getRaw: (post: PostInput) => string;
    getDisplay: (post: PostInput) => string;
    totalCell?: () => SpreadsheetCell;
  };

  const totalPostsQuantity = input.posts.reduce((sum, p) => {
    try {
      return sum.plus(p.quantity || "0");
    } catch {
      return sum;
    }
  }, new Decimal(0));

  const inputDefs: InputFieldDef[] = [
    {
      itemCode: "D.1",
      label: "Função",
      fieldKey: "role",
      kind: "text",
      getRaw: (p) => p.role,
      getDisplay: (p) => p.role || "—",
    },
    {
      itemCode: "D.2",
      label: "Escala",
      fieldKey: "schedule",
      kind: "select",
      getRaw: (p) => p.schedule,
      getDisplay: (p) => SCHEDULE_LABELS.get(p.schedule) ?? p.schedule,
    },
    {
      itemCode: "D.3",
      label: "Quantidade de postos",
      fieldKey: "quantity",
      kind: "number",
      getRaw: (p) => formatPtBrNumber(p.quantity),
      getDisplay: (p) => formatPtBrNumber(p.quantity),
      totalCell: () =>
        makeReadonlyTotalCell(
          formatPtBrNumber(totalPostsQuantity.toFixed()),
          "Soma da quantidade de postos do contrato",
          totalPostsQuantity.toFixed(),
        ),
    },
    {
      itemCode: "D.4",
      label: "Profissionais por posto (cobertura)",
      fieldKey: "coverageFactor",
      kind: "number",
      getRaw: (p) => formatPtBrNumber(p.coverageFactor),
      getDisplay: (p) => formatPtBrNumber(p.coverageFactor),
    },
    {
      itemCode: "D.5",
      label: "Salário-base (R$)",
      fieldKey: "salaryBase",
      kind: "currency",
      getRaw: (p) => formatMoneyForInput(p.salaryBase),
      getDisplay: (p) => safeFormatCurrency(formatCurrency, p.salaryBase),
    },
    {
      itemCode: "D.6",
      label: "Insalubridade (%)",
      fieldKey: "insalubrityRate",
      kind: "percent",
      getRaw: (p) => formatRateForInput(p.allowances.insalubrityRate),
      getDisplay: (p) => formatPtBrPercent(p.allowances.insalubrityRate),
    },
    {
      itemCode: "D.7",
      label: "Base de insalubridade (R$)",
      fieldKey: "insalubrityBase",
      kind: "currency",
      getRaw: (p) => formatMoneyForInput(p.allowances.insalubrityBase ?? "0"),
      getDisplay: (p) => safeFormatCurrency(formatCurrency, p.allowances.insalubrityBase ?? "0"),
    },
    {
      itemCode: "D.8",
      label: "Periculosidade (%)",
      fieldKey: "dangerRate",
      kind: "percent",
      getRaw: (p) => formatRateForInput(p.allowances.dangerRate),
      getDisplay: (p) => formatPtBrPercent(p.allowances.dangerRate),
    },
    {
      itemCode: "D.9",
      label: "Adicional noturno (%)",
      fieldKey: "nightRate",
      kind: "percent",
      getRaw: (p) => formatRateForInput(p.allowances.nightRate),
      getDisplay: (p) => formatPtBrPercent(p.allowances.nightRate),
    },
    {
      itemCode: "D.10",
      label: "Base noturna (R$)",
      fieldKey: "nightBase",
      kind: "currency",
      getRaw: (p) => formatMoneyForInput(p.allowances.nightBase ?? "0"),
      getDisplay: (p) => safeFormatCurrency(formatCurrency, p.allowances.nightBase ?? "0"),
    },
    {
      itemCode: "D.11",
      label: "Tarifa de vale-transporte (R$)",
      fieldKey: "transportFare",
      kind: "currency",
      getRaw: (p) => formatMoneyForInput(p.benefits.transportFare),
      getDisplay: (p) => safeFormatCurrency(formatCurrency, p.benefits.transportFare),
    },
    {
      itemCode: "D.12",
      label: "Viagens por dia",
      fieldKey: "transportTripsPerDay",
      kind: "number",
      getRaw: (p) => formatPtBrNumber(String(p.benefits.transportTripsPerDay)),
      getDisplay: (p) => formatPtBrNumber(String(p.benefits.transportTripsPerDay)),
    },
    {
      itemCode: "D.13",
      label: "Vale-alimentação (R$)",
      fieldKey: "foodAllowance",
      kind: "currency",
      getRaw: (p) => formatMoneyForInput(p.benefits.foodAllowance),
      getDisplay: (p) => safeFormatCurrency(formatCurrency, p.benefits.foodAllowance),
    },
    {
      itemCode: "D.14",
      label: "Coparticipação (R$)",
      fieldKey: "employeeCoparticipation",
      kind: "currency",
      getRaw: (p) => formatMoneyForInput(p.benefits.employeeCoparticipation),
      getDisplay: (p) => safeFormatCurrency(formatCurrency, p.benefits.employeeCoparticipation),
    },
    {
      itemCode: "D.15",
      label: "Substituto em férias",
      fieldKey: "vacationSubstitute",
      kind: "boolean",
      getRaw: (p) => (p.replacement.vacationSubstitute ? "true" : "false"),
      getDisplay: (p) => (p.replacement.vacationSubstitute ? "Sim" : "Não"),
    },
    {
      itemCode: "D.16",
      label: "Substituto intrajornada",
      fieldKey: "intradaySubstitute",
      kind: "boolean",
      getRaw: (p) => (p.replacement.intradaySubstitute ? "true" : "false"),
      getDisplay: (p) => (p.replacement.intradaySubstitute ? "Sim" : "Não"),
    },
  ];

  for (const def of inputDefs) {
    const cells: SpreadsheetCell[] = [
      ...input.posts.map((post, index) => ({
        colIndex: 2 + index,
        postId: post.id,
        postIndex: index,
        kind: def.kind,
        editable: true,
        fieldKey: def.fieldKey,
        rawValue: def.getRaw(post),
        displayValue: def.getDisplay(post),
      })),
      def.totalCell ? def.totalCell() : makeReadonlyTotalCell("—", "Campo informado por posto"),
    ];
    rows.push({
      id: `input-${def.fieldKey}`,
      rowNumber: rowNumber++,
      kind: "input",
      itemCode: def.itemCode,
      label: def.label,
      cells,
    });
  }

  // 2. Blocos calculados: Módulos 1 a 6
  const orderedPostResults = input.posts.map((p) => postResultsById.get(p.id));
  const isInvalid = result.status === "INVALID" || !contract;

  for (const modMeta of MODULE_META) {
    pushSection(`sec-${modMeta.code}`, modMeta.itemPrefix, modMeta.title, modMeta.code);

    const rubrics = collectModuleRubrics(orderedPostResults, contract, modMeta.code);
    rubrics.forEach((rubricDef, rubricIndex) => {
      const itemCode = `${modMeta.itemPrefix}.${String.fromCharCode(65 + (rubricIndex % 26))}${rubricIndex >= 26 ? Math.floor(rubricIndex / 26) : ""}`;
      const cells: SpreadsheetCell[] = input.posts.map((post, index) => {
        if (isInvalid) {
          return {
            colIndex: 2 + index,
            postId: post.id,
            postIndex: index,
            kind: "computed",
            editable: false,
            rawValue: "",
            displayValue: "—",
            formulaText: "Cálculo indisponível enquanto houver erro de validação.",
          };
        }
        const postResult = postResultsById.get(post.id);
        const mod = findModule(postResult?.modules, modMeta.code);
        const rubric = findRubric(mod, rubricDef.code);
        if (!rubric) {
          return {
            colIndex: 2 + index,
            postId: post.id,
            postIndex: index,
            kind: "computed",
            editable: false,
            rawValue: "0.00",
            displayValue: safeFormatCurrency(formatCurrency, "0"),
            formulaText: "Rubrica não aplicável a este posto.",
          };
        }
        return {
          colIndex: 2 + index,
          postId: post.id,
          postIndex: index,
          kind: "computed",
          editable: false,
          rawValue: rubric.value,
          displayValue: safeFormatCurrency(formatCurrency, rubric.value),
          rateDisplay: rubric.rate !== undefined ? formatPtBrPercent(rubric.rate) : undefined,
          formulaText: rubric.formula,
          baseDisplay: safeFormatCurrency(formatCurrency, rubric.base),
          legalReferences: rubric.legalReferences,
        };
      });

      const contractMod = findModule(contract?.modules, modMeta.code);
      const contractRubric = findRubric(contractMod, rubricDef.code);
      cells.push({
        colIndex: totalColIndex,
        isContractTotal: true,
        kind: "computed",
        editable: false,
        rawValue: isInvalid || !contractRubric ? "" : contractRubric.value,
        displayValue: isInvalid || !contractRubric ? "—" : safeFormatCurrency(formatCurrency, contractRubric.value),
        rateDisplay: !isInvalid && contractRubric?.rate !== undefined ? formatPtBrPercent(contractRubric.rate) : undefined,
        formulaText: isInvalid
          ? "Cálculo indisponível enquanto houver erro de validação."
          : contractRubric?.formula ?? "Consolidação do contrato",
        legalReferences: contractRubric?.legalReferences,
      });

      rows.push({
        id: `rubric-${modMeta.code}-${rubricDef.code}`,
        rowNumber: rowNumber++,
        kind: "rubric",
        itemCode,
        label: rubricDef.label,
        moduleCode: modMeta.code,
        cells,
      });
    });

    // Subtotal do módulo
    const subtotalCells: SpreadsheetCell[] = input.posts.map((post, index) => {
      if (isInvalid) {
        return {
          colIndex: 2 + index,
          postId: post.id,
          postIndex: index,
          kind: "computed",
          editable: false,
          rawValue: "",
          displayValue: "—",
        };
      }
      const postResult = postResultsById.get(post.id);
      const mod = findModule(postResult?.modules, modMeta.code);
      return {
        colIndex: 2 + index,
        postId: post.id,
        postIndex: index,
        kind: "computed",
        editable: false,
        rawValue: mod?.total ?? "0.00",
        displayValue: safeFormatCurrency(formatCurrency, mod?.total ?? "0"),
        formulaText: `Subtotal por empregado · ${modMeta.title}`,
      };
    });

    const contractMod = findModule(contract?.modules, modMeta.code);
    subtotalCells.push({
      colIndex: totalColIndex,
      isContractTotal: true,
      kind: "computed",
      editable: false,
      rawValue: isInvalid || !contractMod ? "" : contractMod.total,
      displayValue: isInvalid || !contractMod ? "—" : safeFormatCurrency(formatCurrency, contractMod.total),
      formulaText: `Consolidado no contrato · ${modMeta.title}`,
    });

    rows.push({
      id: `subtotal-${modMeta.code}`,
      rowNumber: rowNumber++,
      kind: "subtotal",
      itemCode: `${modMeta.itemPrefix}.Σ`,
      label: modMeta.subtotalLabel,
      moduleCode: modMeta.code,
      cells: subtotalCells,
    });
  }

  // 3. Linhas finais de consolidação
  pushSection("sec-totais", "T", "Consolidação de custos e preço final");

  rows.push({
    id: "summary-employee-cost",
    rowNumber: rowNumber++,
    kind: "summary",
    itemCode: "T.1",
    label: "Custo mensal por empregado",
    cells: [
      ...input.posts.map((post, index) => {
        const postResult = postResultsById.get(post.id);
        return {
          colIndex: 2 + index,
          postId: post.id,
          postIndex: index,
          kind: "computed" as const,
          editable: false,
          rawValue: isInvalid || !postResult ? "" : postResult.employeeCost,
          displayValue: isInvalid || !postResult ? "—" : safeFormatCurrency(formatCurrency, postResult.employeeCost),
          formulaText: "Total mensal por empregado (Módulos 1 a 6)",
        };
      }),
      makeReadonlyTotalCell("—", "Média não aplicável entre funções distintas"),
    ],
  });

  rows.push({
    id: "summary-post-cost",
    rowNumber: rowNumber++,
    kind: "summary",
    itemCode: "T.2",
    label: "Valor mensal por posto",
    cells: [
      ...input.posts.map((post, index) => {
        const postResult = postResultsById.get(post.id);
        return {
          colIndex: 2 + index,
          postId: post.id,
          postIndex: index,
          kind: "computed" as const,
          editable: false,
          rawValue: isInvalid || !postResult ? "" : postResult.costPerPost,
          displayValue: isInvalid || !postResult ? "—" : safeFormatCurrency(formatCurrency, postResult.costPerPost),
          formulaText: "Valor mensal do grupo ÷ quantidade de postos",
        };
      }),
      makeReadonlyTotalCell("—", "Valor unitário varia por posto"),
    ],
  });

  rows.push({
    id: "summary-group-cost",
    rowNumber: rowNumber++,
    kind: "summary",
    itemCode: "T.3",
    label: "Valor mensal do grupo de postos",
    cells: [
      ...input.posts.map((post, index) => {
        const postResult = postResultsById.get(post.id);
        return {
          colIndex: 2 + index,
          postId: post.id,
          postIndex: index,
          kind: "computed" as const,
          editable: false,
          rawValue: isInvalid || !postResult ? "" : postResult.contractCost,
          displayValue: isInvalid || !postResult ? "—" : safeFormatCurrency(formatCurrency, postResult.contractCost),
          formulaText: "Valor mensal por posto × quantidade de postos",
        };
      }),
      {
        colIndex: totalColIndex,
        isContractTotal: true,
        kind: "computed",
        editable: false,
        rawValue: isInvalid || !contract ? "" : contract.totalMonthly,
        displayValue: isInvalid || !contract ? "—" : safeFormatCurrency(formatCurrency, contract.totalMonthly),
        formulaText: "Soma do valor mensal de todos os grupos de postos",
      },
    ],
  });

  const globalTotal =
    !isInvalid && contract
      ? new Decimal(contract.totalMonthly).times(input.contract.durationMonths).toFixed(2)
      : "";

  rows.push({
    id: "summary-global-contract",
    rowNumber: rowNumber++,
    kind: "summary",
    itemCode: "T.4",
    label: `Valor global do contrato (${input.contract.durationMonths} meses)`,
    cells: [
      ...input.posts.map((post, index) => {
        const postResult = postResultsById.get(post.id);
        const postGlobal =
          !isInvalid && postResult
            ? new Decimal(postResult.contractCost).times(input.contract.durationMonths).toFixed(2)
            : "";
        return {
          colIndex: 2 + index,
          postId: post.id,
          postIndex: index,
          kind: "computed" as const,
          editable: false,
          rawValue: postGlobal,
          displayValue: postGlobal ? safeFormatCurrency(formatCurrency, postGlobal) : "—",
          formulaText: `Valor mensal do grupo × ${input.contract.durationMonths} meses`,
        };
      }),
      {
        colIndex: totalColIndex,
        isContractTotal: true,
        kind: "computed",
        editable: false,
        rawValue: globalTotal,
        displayValue: globalTotal ? safeFormatCurrency(formatCurrency, globalTotal) : "—",
        formulaText: `Valor mensal do contrato × ${input.contract.durationMonths} meses`,
      },
    ],
  });

  return { columns, rows };
}

export function applyCellEdit(
  input: CalculationInput,
  postIndex: number,
  fieldKey: EditableFieldKey,
  rawInput: string,
  manuallyAdjustedCoverage?: Set<string>,
): { ok: true; nextInput: CalculationInput; markCoverageAdjusted?: string } | { ok: false; error: string } {
  const post = input.posts[postIndex];
  if (!post) {
    return { ok: false, error: "Posto não encontrado." };
  }

  let updatedPost: PostInput = post;
  let markCoverageAdjusted: string | undefined;

  switch (fieldKey) {
    case "role": {
      updatedPost = { ...post, role: rawInput.trimStart() };
      break;
    }
    case "schedule": {
      const manuallyAdjusted = manuallyAdjustedCoverage?.has(post.id) ?? false;
      updatedPost = updatePostSchedule(post, rawInput, manuallyAdjusted);
      break;
    }
    case "quantity": {
      const parsed = parsePtBrDecimal(rawInput, { allowZero: true, maxDecimals: 4, label: "Quantidade de postos" });
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, quantity: parsed.value };
      break;
    }
    case "coverageFactor": {
      const parsed = parsePtBrDecimal(rawInput, { allowZero: false, maxDecimals: 4, label: "Profissionais por posto" });
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, coverageFactor: parsed.value };
      markCoverageAdjusted = post.id;
      break;
    }
    case "salaryBase": {
      const parsed = parsePtBrCurrency(rawInput, "Salário-base");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, salaryBase: parsed.value };
      break;
    }
    case "insalubrityRate": {
      const parsed = parsePtBrPercentToRate(rawInput, "Insalubridade (%)");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, allowances: { ...post.allowances, insalubrityRate: parsed.rate } };
      break;
    }
    case "insalubrityBase": {
      const parsed = parsePtBrCurrency(rawInput, "Base de insalubridade");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, allowances: { ...post.allowances, insalubrityBase: parsed.value } };
      break;
    }
    case "dangerRate": {
      const parsed = parsePtBrPercentToRate(rawInput, "Periculosidade (%)");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, allowances: { ...post.allowances, dangerRate: parsed.rate } };
      break;
    }
    case "nightRate": {
      const parsed = parsePtBrPercentToRate(rawInput, "Adicional noturno (%)");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, allowances: { ...post.allowances, nightRate: parsed.rate } };
      break;
    }
    case "nightBase": {
      const parsed = parsePtBrCurrency(rawInput, "Base noturna");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, allowances: { ...post.allowances, nightBase: parsed.value } };
      break;
    }
    case "transportFare": {
      const parsed = parsePtBrCurrency(rawInput, "Tarifa de vale-transporte");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, benefits: { ...post.benefits, transportFare: parsed.value } };
      break;
    }
    case "transportTripsPerDay": {
      const parsed = parsePtBrDecimal(rawInput, { allowZero: true, maxDecimals: 2, label: "Viagens por dia" });
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, benefits: { ...post.benefits, transportTripsPerDay: parsed.value } };
      break;
    }
    case "foodAllowance": {
      const parsed = parsePtBrCurrency(rawInput, "Vale-alimentação");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, benefits: { ...post.benefits, foodAllowance: parsed.value } };
      break;
    }
    case "employeeCoparticipation": {
      const parsed = parsePtBrCurrency(rawInput, "Coparticipação");
      if (!parsed.ok) return parsed;
      updatedPost = { ...post, benefits: { ...post.benefits, employeeCoparticipation: parsed.value } };
      break;
    }
    case "vacationSubstitute": {
      const next = rawInput === "true";
      updatedPost = { ...post, replacement: { ...post.replacement, vacationSubstitute: next } };
      break;
    }
    case "intradaySubstitute": {
      const next = rawInput === "true";
      updatedPost = { ...post, replacement: { ...post.replacement, intradaySubstitute: next } };
      break;
    }
  }

  return {
    ok: true,
    nextInput: {
      ...input,
      posts: input.posts.map((item, idx) => (idx === postIndex ? updatedPost : item)),
    },
    markCoverageAdjusted,
  };
}
