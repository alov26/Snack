import { MAX_BUDGET, MIN_BUDGET } from "./config";

/** Возвращает бюджет как целое число от 1 до 10 000 или null, если ввод не подходит. */
export function validateBudget(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < MIN_BUDGET || amount > MAX_BUDGET) return null;
  return amount;
}
