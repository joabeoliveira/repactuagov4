import { Decimal as DecimalCtor } from "decimal.js";

export const Decimal = DecimalCtor;
export type DecimalInstance = InstanceType<typeof DecimalCtor>;
export type DecimalValue = ConstructorParameters<typeof DecimalCtor>[0];
export type Decimal = DecimalInstance;
export const MONEY_SCALE = 2;
export const ROUNDING = DecimalCtor.ROUND_HALF_UP;

export function money(value: DecimalValue): DecimalInstance {
  return new Decimal(value).toDecimalPlaces(MONEY_SCALE, ROUNDING);
}

export function fraction(value: DecimalValue): DecimalInstance {
  return new Decimal(value);
}

export function decimalString(value: DecimalValue): string {
  return money(value).toFixed(MONEY_SCALE);
}

export function nonNegative(value: DecimalInstance): DecimalInstance {
  return value.isNegative() ? new Decimal(0) : value;
}
