import type { Offer } from "./api";

/** Город, для которого собраны акции. Меняется только здесь. */
export const CITY_LABEL: string = "Москва";
/** Заглушка: пока город не выбран, строка с городом в подвале не показывается. */
export const CITY_PLACEHOLDER = "[ГОРОД]";

export function isCityKnown(label: string): boolean {
  return label.trim() !== "" && label.trim() !== CITY_PLACEHOLDER;
}

export type AnalyticsDataMode = "demo" | "real" | "mixed";

// Учебные карточки — только по явному VITE_API_MODE=mock и в тестах. Предпросмотр Lovable
// (dev-сервер) работает с настоящим каталогом Supabase, как и опубликованный сайт.
export const USE_MOCK_CATALOG =
  import.meta.env.VITE_API_MODE === "mock" || import.meta.env.MODE === "test";
/**
 * Кнопка «Отправить в Telegram» (ДЗ №3). Показывается в режиме заглушки, в предпросмотре и
 * локальном запуске (DEV) и на опубликованном сайте только при VITE_TELEGRAM_ENABLED=true,
 * когда серверная функция развёрнута.
 */
export const TELEGRAM_ENABLED =
  USE_MOCK_CATALOG ||
  import.meta.env.DEV ||
  import.meta.env["VITE_TELEGRAM_ENABLED"] === "true";
/** Ссылка на тестовый чат (необязательно): по ней человек находит отправленное сообщение. */
export const TELEGRAM_CHAT_URL: string | undefined =
  import.meta.env["VITE_TELEGRAM_CHAT_URL"] || undefined;
const TEAM_SUPABASE_URL = "https://bxtqwlkmjxalsiuusgdq.supabase.co";
export const CATALOG_SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || TEAM_SUPABASE_URL;
const IS_TEAM_CATALOG = CATALOG_SUPABASE_URL === TEAM_SUPABASE_URL;
const preparedCatalogSetting = import.meta.env["VITE_PREPARED_CATALOG"];
export const USE_PREPARED_CATALOG =
  (IS_TEAM_CATALOG &&
    (preparedCatalogSetting === "true" ||
      (preparedCatalogSetting !== "false" && import.meta.env.PROD))) ||
  (preparedCatalogSetting === "true" &&
    CATALOG_SUPABASE_URL === "https://wkuwlmlhhgbtontyegkb.supabase.co");
export const USE_TEAM_CATALOG_VIEW = USE_PREPARED_CATALOG && IS_TEAM_CATALOG;
const DEFAULT_DATA_MODE = USE_MOCK_CATALOG ? "demo" : "real";

export function getOffersDataMode(offers: readonly Pick<Offer, "is_demo">[]): AnalyticsDataMode {
  if (offers.length === 0) return DEFAULT_DATA_MODE;
  const hasDemo = offers.some((offer) => offer.is_demo);
  const hasReal = offers.some((offer) => !offer.is_demo);
  if (hasDemo && hasReal) return "mixed";
  return hasDemo ? "demo" : "real";
}

export const DEFAULT_BUDGET = 300;
export const MIN_BUDGET = 1;
export const MAX_BUDGET = 10000;
export const BUDGET_CHIPS = [150, 300, 500, 1000] as const;
export const DEBOUNCE_MS = 500;
export const EXPANDED_METRO_RADIUS_METERS = 2000;
export const ENDING_SOON_DAYS = 3;
