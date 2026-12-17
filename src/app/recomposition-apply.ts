import { Decimal, decimalString } from "../../dist/src/engine/index.js";
import type {
  BenefitsInput,
  CalculationInput,
  DecimalString,
  InputItem,
  PostInput,
  ReadjustmentOptions,
  ReequilibriumOptions,
  RepactuationBenefitsOverride,
  RepactuationOptions,
} from "@/engine/types";

function d(value: Decimal | DecimalString | number): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

function scaled(value: DecimalString, factor: Decimal): DecimalString {
  return decimalString(d(value).times(factor));
}

function decimalBenefit(
  value: DecimalString | number | undefined,
  fallback: DecimalString | number,
): DecimalString | number {
  return value === undefined ? fallback : decimalString(d(value));
}

function updateBenefits(benefits: BenefitsInput, override?: RepactuationBenefitsOverride): BenefitsInput {
  if (!override) return { ...benefits };
  return {
    ...benefits,
    transportFare: decimalBenefit(override.transportFare, benefits.transportFare) as string,
    transportTripsPerDay: decimalBenefit(override.transportTripsPerDay, benefits.transportTripsPerDay),
    foodAllowance: decimalBenefit(override.foodAllowance, benefits.foodAllowance) as string,
    employeeCoparticipation: decimalBenefit(override.employeeCoparticipation, benefits.employeeCoparticipation) as string,
  };
}

function indexItems(items: InputItem[], indexForItem: (item: InputItem) => Decimal): InputItem[] {
  return items.map((item) => {
    const index = indexForItem(item);
    return { ...item, unitValue: decimalString(d(item.unitValue).times(new Decimal(1).plus(index))) };
  });
}

function scaleItems(items: InputItem[], factor: Decimal): InputItem[] {
  return items.map((item) => ({ ...item, unitValue: scaled(item.unitValue, factor) }));
}

function scaleAllowanceBases(post: PostInput, factor: Decimal): PostInput["allowances"] {
  const allowances = post.allowances;
  return {
    ...allowances,
    ...(allowances.insalubrityBase === undefined ? {} : { insalubrityBase: scaled(allowances.insalubrityBase, factor) }),
    ...(allowances.nightBase === undefined ? {} : { nightBase: scaled(allowances.nightBase, factor) }),
    ...(allowances.reducedNightHourValue === undefined
      ? {}
      : { reducedNightHourValue: scaled(allowances.reducedNightHourValue, factor) }),
  };
}

function scaleBenefits(post: PostInput, factor: Decimal): PostInput["benefits"] {
  const benefits = post.benefits;
  return {
    ...benefits,
    transportFare: scaled(benefits.transportFare, factor),
    foodAllowance: scaled(benefits.foodAllowance, factor),
    employeeCoparticipation: scaled(benefits.employeeCoparticipation, factor),
  };
}

/**
 * Aplica os parâmetros de repactuação sobre uma cópia de `CalculationInput`,
 * espelhando a lógica de `calculateRepactuation` do motor.
 */
export function applyRepactuationToInput(
  input: CalculationInput,
  options: RepactuationOptions,
): CalculationInput {
  const globalIndex = d(options.inputIndex ?? 0);
  if (!globalIndex.isFinite() || globalIndex.isNegative()) {
    throw new Error("REPACTUATION_INPUT_INDEX_INVALID");
  }

  return {
    ...input,
    posts: input.posts.map((post) => {
      const index = d(options.inputIndexByPost?.[post.id] ?? globalIndex);
      if (!index.isFinite() || index.isNegative()) {
        throw new Error(`REPACTUATION_INPUT_INDEX_INVALID:${post.id}`);
      }
      return {
        ...post,
        salaryBase:
          options.newSalaryBaseByPost?.[post.id] === undefined
            ? post.salaryBase
            : decimalString(d(options.newSalaryBaseByPost[post.id]!)),
        benefits: updateBenefits(post.benefits, options.newBenefitsByPost?.[post.id]),
        inputs: indexItems(post.inputs ?? [], () => index),
      };
    }),
    globalInputs: indexItems(input.globalInputs, (item) => {
      const allocation = item.allocation ?? (item.postId ? "EMPLOYEE" : "GLOBAL");
      if (allocation === "GLOBAL") return globalIndex;
      const postId = item.postId;
      if (!postId) return globalIndex;
      const index = d(options.inputIndexByPost?.[postId] ?? globalIndex);
      if (!index.isFinite() || index.isNegative()) {
        throw new Error(`REPACTUATION_INPUT_INDEX_INVALID:${postId}`);
      }
      return index;
    }),
  };
}

/**
 * Aplica o reajuste em sentido estrito sobre uma cópia de `CalculationInput`,
 * espelhando a lógica de `calculateReadjustment` do motor.
 */
export function applyReadjustmentToInput(
  input: CalculationInput,
  options: ReadjustmentOptions,
): CalculationInput {
  const indexRate = d(options.indexRate ?? 0);
  if (!indexRate.isFinite() || indexRate.lt(0)) {
    throw new Error("READJUSTMENT_INDEX_INVALID");
  }
  const factor = new Decimal(1).plus(indexRate);
  const applyLabor = options.applyToLabor === true && !factor.eq(1);

  return {
    ...input,
    posts: input.posts.map((post) => ({
      ...(applyLabor
        ? {
            ...post,
            salaryBase: scaled(post.salaryBase, factor),
            allowances: scaleAllowanceBases(post, factor),
            benefits: scaleBenefits(post, factor),
          }
        : post),
      inputs: factor.eq(1) ? (post.inputs ?? []).map((item) => ({ ...item })) : scaleItems(post.inputs ?? [], factor),
    })),
    globalInputs: factor.eq(1) ? input.globalInputs.map((item) => ({ ...item })) : scaleItems(input.globalInputs, factor),
  };
}

function parseVariation(value: DecimalString | number | undefined, code: string): Decimal {
  const rate = d(value ?? 0);
  if (!rate.isFinite() || rate.lte(-1)) {
    throw new Error(code);
  }
  return rate;
}

/**
 * Aplica as variações do reequilíbrio econômico-financeiro sobre uma cópia de
 * `CalculationInput`, espelhando a lógica de `calculateReequilibrium` do motor.
 */
export function applyReequilibriumToInput(
  input: CalculationInput,
  options: ReequilibriumOptions,
): CalculationInput {
  const labor = parseVariation(options.variations?.labor, "REEQUILIBRIUM_LABOR_VARIATION_INVALID");
  const benefits = parseVariation(options.variations?.benefits, "REEQUILIBRIUM_BENEFITS_VARIATION_INVALID");
  const inputs = parseVariation(options.variations?.inputs, "REEQUILIBRIUM_INPUTS_VARIATION_INVALID");

  const laborFactor = new Decimal(1).plus(labor);
  const benefitsFactor = new Decimal(1).plus(benefits);
  const inputsFactor = new Decimal(1).plus(inputs);

  return {
    ...input,
    posts: input.posts.map((post) => {
      let revised: PostInput = post;
      if (!labor.isZero()) {
        revised = {
          ...revised,
          salaryBase: scaled(revised.salaryBase, laborFactor),
          allowances: scaleAllowanceBases(revised, laborFactor),
        };
      }
      if (!benefits.isZero()) {
        revised = {
          ...revised,
          benefits: scaleBenefits(revised, benefitsFactor),
        };
      }
      return {
        ...revised,
        inputs: inputs.isZero()
          ? (post.inputs ?? []).map((item) => ({ ...item }))
          : scaleItems(post.inputs ?? [], inputsFactor),
      };
    }),
    globalInputs: inputs.isZero()
      ? input.globalInputs.map((item) => ({ ...item }))
      : scaleItems(input.globalInputs, inputsFactor),
  };
}
