/** Город, для которого собраны акции. Меняется только здесь. */
export const CITY_LABEL: string = "[ГОРОД]";
/** Заглушка: пока город не выбран, строка с городом в подвале не показывается. */
export const CITY_PLACEHOLDER = "[ГОРОД]";

export function isCityKnown(label: string): boolean {
  return label.trim() !== "" && label.trim() !== CITY_PLACEHOLDER;
}

export const DEFAULT_BUDGET = 300;
export const MIN_BUDGET = 1;
export const MAX_BUDGET = 10000;
export const BUDGET_CHIPS = [150, 300, 500, 1000] as const;
export const DEBOUNCE_MS = 500;
export const ENDING_SOON_DAYS = 3;
