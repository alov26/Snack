import { USE_MOCK_CATALOG } from "../config";
import { mockApi } from "./mockApi";
import { supabaseApi } from "./supabaseApi";
import type { Api } from "./types";
import { analyticsApi } from "./analyticsApi";

/**
 * Единственная точка входа в данные. Компоненты и хуки импортируют только `api` отсюда.
 * VITE_API_MODE можно явно задать как "supabase" или "mock".
 * По умолчанию (в том числе в предпросмотре Lovable) используется Supabase; mock — только при VITE_API_MODE=mock.
 */
export const api: Api & typeof analyticsApi = {
  ...(USE_MOCK_CATALOG ? mockApi : supabaseApi),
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
  CatalogPage,
  CatalogPageQuery,
  CatalogScope,
  Category,
  Channel,
  EventName,
  EventParams,
  FavoriteItem,
  MetroCatalog,
  MetroStation,
  Offer,
  OfferAddress,
  OfferPriceRangeQuery,
  Point,
  SortOrder,
  TelegramDeliveryStatus,
  TelegramEventBase,
  TelegramSendInput,
  TelegramSendResult,
} from "./types";
