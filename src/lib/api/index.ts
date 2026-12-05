import { mockApi } from "./mockApi";
import { supabaseApi } from "./supabaseApi";
import type { Api } from "./types";

/**
 * Единственная точка входа в данные. Компоненты и хуки импортируют только `api` отсюда.
 * VITE_API_MODE можно явно задать как "supabase" или "mock".
 * По умолчанию локальная разработка использует mock, production — Supabase.
 */
const apiMode = import.meta.env.VITE_API_MODE;
const useMockApi = import.meta.env.DEV && apiMode !== "supabase";

export const api: Api = useMockApi ? mockApi : supabaseApi;

export { ApiError } from "./types";
export type {
  Api,
  ApiErrorCode,
  Brand,
  Category,
  Channel,
  EventName,
  FavoriteItem,
  Offer,
  SortOrder,
} from "./types";
