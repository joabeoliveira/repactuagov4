import { Decimal } from "../../dist/src/engine/index.js";
import type { PostInput, PostResult, ReplacementInput } from "@/engine/types";

const replacementFields: Record<string, keyof ReplacementInput> = {
  M4_FERIAS_REPOSICAO: "vacationSubstitute",
  M4_AUSENCIAS_LEGAIS: "legalAbsence",
  M4_PATERNIDADE: "paternity",
  M4_ACIDENTE: "accident",
  M4_MATERNIDADE: "maternity",
  M4_INTRADAY: "intradaySubstitute",
};

export function rubricRateNotes(
  posts: PostResult[],
  inputPosts: PostInput[],
  moduleCode: string,
  rubricCode: string,
): string[] {
  const rates = posts.flatMap((post, index) => {
    const row = post.modules.find((module) => module.code === moduleCode)?.rubrics.find((rubric) => rubric.code === rubricCode);
    if (row?.rate === undefined) return [];
    const field = replacementFields[rubricCode];
    const replacement = inputPosts.find((item) => item.id === post.postId)?.replacement;
    const disabled = field !== undefined && replacement !== undefined && (
      field === "intradaySubstitute" ? !replacement[field] : replacement[field] === false
    );
    const rate = new Decimal(row.rate);
    const percentage = rate.times(100).toFixed(2).replace(".", ",");
    return [{ post: `Posto ${index + 1}`, rate, disabled, text: disabled ? `Desativado · parâmetro ${percentage}%` : `Percentual: ${percentage}%` }];
  });

  if (rates.length === 0) return [];
  if (rates.every((rate) => rate.rate.equals(rates[0]!.rate) && rate.disabled === rates[0]!.disabled)) return [rates[0]!.text];
  return rates.map((rate) => `${rate.post}: ${rate.text}`);
}
