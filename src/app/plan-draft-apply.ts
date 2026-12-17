import type { InputItem, PostInput } from "@/engine/types";
import type { PlanDraftPost, PlanDraftSchedule } from "@/server/plan-draft";
import { updatePostSchedule } from "./coverage";

export const SCHEDULE_LABELS: Record<PlanDraftSchedule, string> = {
  "40H_SEG_SEX": "40h (seg–sex)",
  "44H_SEG_SEX": "44h (seg–sex)",
  "44H_SEG_SAB": "44h (seg–sáb)",
  "12X36_DIURNO": "12×36 diurno",
  "12X36_NOTURNO": "12×36 noturno",
  POSTO_24H: "Posto 24h",
  PERSONALIZADA: "Personalizada",
};

export const INPUT_CATEGORY_LABELS: Record<string, string> = {
  UNIFORMES: "Uniformes",
  EPI: "EPI",
  MATERIAIS: "Materiais",
  EQUIPAMENTOS: "Equipamentos",
};

export function formatScheduleLabel(schedule: string): string {
  return SCHEDULE_LABELS[schedule as PlanDraftSchedule] ?? schedule;
}

export function formatInputCategoryLabel(category: string): string {
  return INPUT_CATEGORY_LABELS[category] ?? category;
}

function formatBrDate(dateInput?: string): string {
  if (dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [year, month, day] = dateInput.split("-");
    return `${day}/${month}/${year}`;
  }
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear());
  return `${day}/${month}/${year}`;
}

function makeUniqueId(base: string, usedIds: Set<string>): string {
  let candidate = base;
  let counter = 2;
  while (usedIds.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  usedIds.add(candidate);
  return candidate;
}

export type ConvertPlanDraftOptions = {
  existingPostIds?: string[];
  idPrefix?: string;
  appliedDate?: string;
};

/**
 * Converte postos de um rascunho gerado por IA em `PostInput[]` completos,
 * prontos para serem aplicados na planilha PCFP.
 */
export function convertPlanDraftToPosts(
  draftPosts: PlanDraftPost[],
  options: ConvertPlanDraftOptions = {},
): PostInput[] {
  const usedIds = new Set<string>(options.existingPostIds ?? []);
  const prefix = options.idPrefix ?? `ia-${Date.now().toString(36)}`;
  const dateLabel = formatBrDate(options.appliedDate);
  const allocationReason = `Valor estimado por IA em ${dateLabel}; confirme com pesquisa de preços.`;

  return draftPosts.map((draft, postIndex) => {
    const postId = makeUniqueId(`${prefix}-post-${postIndex + 1}`, usedIds);
    const inputs: InputItem[] = draft.inputs.map((item, itemIndex) => ({
      id: `${postId}-item-${itemIndex + 1}`,
      code: `${draft.code}-INP-${itemIndex + 1}`,
      label: item.label,
      category: item.category,
      postId,
      allocation: "EMPLOYEE",
      allocationReason,
      quantity: item.quantity,
      unitValue: item.unitValue,
      residualValue: "0",
      usefulLifeMonths: item.usefulLifeMonths,
      ...(item.replacementFrequencyMonths ? { replacementFrequencyMonths: item.replacementFrequencyMonths } : {}),
      ...(item.technicalSpecification ? { technicalSpecification: item.technicalSpecification } : {}),
      priceSource: "",
      unit: item.unit,
    }));

    const basePost: PostInput = {
      id: postId,
      code: draft.code,
      role: draft.role,
      quantity: draft.quantity,
      schedule: draft.schedule,
      coverageFactor: draft.coverageFactor || "1",
      salaryBase: draft.salaryBase,
      allowances: {
        insalubrityRate: draft.insalubrityRate,
        dangerRate: draft.dangerRate,
        nightRate: draft.nightRate,
      },
      benefits: {
        transportFare: draft.transportFare,
        transportTripsPerDay: draft.transportTripsPerDay,
        foodAllowance: draft.foodAllowance,
        employeeCoparticipation: draft.employeeCoparticipation,
      },
      replacement: {
        vacationSubstitute: draft.vacationSubstitute,
        intradaySubstitute: draft.intradaySubstitute,
      },
      inputs,
    };

    if (!draft.coverageFactor) {
      return updatePostSchedule(basePost, draft.schedule, false);
    }
    return basePost;
  });
}

/**
 * Aplica os postos convertidos à lista atual, substituindo ou acrescentando.
 */
export function applyPlanDraftPosts(
  existingPosts: PostInput[],
  incomingPosts: PostInput[],
  mode: "replace" | "append",
): PostInput[] {
  if (mode === "replace") {
    return incomingPosts;
  }
  const usedIds = new Set(existingPosts.map((post) => post.id));
  const deduplicated = incomingPosts.map((post) => {
    if (!usedIds.has(post.id)) {
      usedIds.add(post.id);
      return post;
    }
    const nextId = makeUniqueId(post.id, usedIds);
    return {
      ...post,
      id: nextId,
      inputs: post.inputs?.map((item, idx) => ({
        ...item,
        id: `${nextId}-item-${idx + 1}`,
        postId: nextId,
      })),
    };
  });
  return [...existingPosts, ...deduplicated];
}
