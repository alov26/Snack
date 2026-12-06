import { mockApi } from "./mockApi";
import { supabaseApi } from "./supabaseApi";
import type { Api } from "./types";
import { analyticsApi } from "./analyticsApi";

/**
 * Единственная точка входа в данные. Компоненты и хуки импортируют только `api` отсюда.
 * VITE_API_MODE можно явно задать как "supabase" или "mock".
 * По умолчанию локальная разработка использует mock, production — Supabase.
 */
const apiMode = import.meta.env.VITE_API_MODE;
const useMockApi = import.meta.env.DEV && apiMode !== "supabase";
const usePagedCatalog =
  import.meta.env.DEV && import.meta.env["VITE_CATALOG_FIRST_PAGE"] === "true" && !useMockApi;
const { listCatalogPage, ...supabase } = supabaseApi;

export const api: Api & typeof analyticsApi = {
  ...(useMockApi ? mockApi : supabase),
  ...(usePagedCatalog ? { listCatalogPage, trackEvent: async () => {} } : {}),
  ...analyticsApi,
};

export type {
  AnalyticsPeriod,
  AnalyticsDataMode,
  AnalyticsOptions,
  AnalyticsUser,
  DashboardData,
} from "./analyticsApi";

export { ApiError } from "./types";
export type {
  Api,
  ApiErrorCode,
  AnalyticsFilter,
  Brand,
  CatalogDataMode,
  CatalogOffersQuery,
  CatalogPageQuery,
  CatalogScope,
  Category,
  Channel,
  EventName,
  EventParams,
  FavoriteItem,
  CatalogPage,
  MetroCatalog,
  MetroStation,
  Offer,
  OfferAddress,
  Point,
  SortOrder,
} from "./types";
