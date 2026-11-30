import { MAX_BUDGET, MIN_BUDGET } from "./config";

/** Возвращает бюджет как целое число от 1 до 10 000 или null, если ввод не подходит. */
export function validateBudget(raw: string): number | null {
  // «1 000» и «300 ₽» — обычная запись суммы: пробелы (в т. ч. неразрывные) и знак рубля не мешают.
  const value = raw.replace(/[\s\u00a0\u202f]/g, "").replace(/(₽|руб\.?|р\.?)$/i, "");
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < MIN_BUDGET || amount > MAX_BUDGET) return null;
  return amount;
}
