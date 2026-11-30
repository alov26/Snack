import { mockApi } from "./mockApi";
import { supabaseApi } from "./supabaseApi";
import type { Api } from "./types";

/**
 * Единственная точка входа в данные. Компоненты и хуки импортируют только `api` отсюда.
 * Режим задаётся переменной VITE_API_MODE: "supabase" — боевой backend, иначе — mock.
 */
export const api: Api = import.meta.env.VITE_API_MODE === "supabase" ? supabaseApi : mockApi;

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
