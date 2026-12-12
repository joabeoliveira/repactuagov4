import { Decimal } from "../../dist/src/engine/index.js";
import type { PostInput } from "@/engine/types";

const suggestedFactors: Record<string, string> = {
  "40H_SEG_SEX": "1",
  "44H_SEG_SEX": "1",
  "44H_SEG_SAB": "1",
  "12X36_DIURNO": "2",
  "12X36_NOTURNO": "2",
  POSTO_24H: "4",
};

export function updatePostSchedule(post: PostInput, schedule: string, manuallyAdjusted: boolean): PostInput {
  const nextSuggestion = suggestedFactors[schedule];
  return {
    ...post,
    schedule,
    coverageFactor: !manuallyAdjusted && nextSuggestion !== undefined ? nextSuggestion : post.coverageFactor,
  };
}

function formatQuantity(value: Decimal): string {
  const [whole, fraction] = value.toFixed().split(".");
  return `${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${fraction ? `,${fraction}` : ""}`;
}

export function describeCoverage(quantity: string, factor: string): string {
  const posts = new Decimal(quantity);
  const perPost = new Decimal(factor);
  if (!posts.isFinite() || posts.isNegative() || !perPost.isFinite() || perPost.lte(0)) {
    return "Confira a quantidade de postos e de profissionais por posto para calcular a cobertura.";
  }
  const total = posts.times(perPost);
  return `${formatQuantity(posts)} ${posts.equals(1) ? "posto" : "postos"} × ${formatQuantity(perPost)} por posto = ${formatQuantity(total)} ${total.equals(1) ? "profissional equivalente" : "profissionais equivalentes"} no cálculo.`;
}
