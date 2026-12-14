import type { OfferFilters } from "../filters";
import type { CatalogCard } from "../catalog";
import type { VkusnoMenuPeriod } from "../vkusnoMenu";

export type Channel = "in_restaurant" | "app" | "delivery" | "takeaway";

export type Category = "burgers" | "rolls" | "pizza" | "chicken" | "drinks" | "combo" | "other";

export interface Brand {
  id: string;
  name: string;
  logo_url: string | null;
  official_url: string;
  color?: string;
}

export interface OfferAddress {
  address: string;
  offerId?: string;
  composition?: string[];
  price?: number;
  oldPrice: number | null;
  sourceUrl?: string;
  distanceMeters?: number;
  menuAvailability?: string[];
  availabilityNotes?: string[];
  menuVariants?: { composition: string[]; sourceUrl: string; availability: string | null }[];
}

export interface Offer {
  id: string;
  brand: Brand;
  title: string;
  /** Целые рубли. */
  price: number;
  priceRange?: { min: number; max: number };
  old_price: number | null;
  composition: string[];
  conditions: string;
  restrictions: string | null;
  city: string | null;
  channels: Channel[];
  categories: Category[];
  /** Одна-две эмодзи для наклейки на карточке, например «🍔🍵». */
  emoji: string | null;
  /** ISO-дата. */
  valid_from: string | null;
  /** ISO-дата; null — бессрочно. */
  valid_to: string | null;
  source_url: string;
  /** ISO-дата. */
  checked_at: string;
  is_demo: boolean;
  addresses?: OfferAddress[];
  addressCount?: number;
  relatedOfferIds?: string[];
  menuVariantCount?: number;
}

export interface FavoriteItem {
  offer: Offer;
  saved_at: string;
}

export interface Point {
  lat: number;
  lng: number;
}

export interface MetroStation extends Point {
  id: string;
  name: string;
  line: string;
  color: string;
}

export interface MetroCatalog {
  stations: MetroStation[];
  offerDistancesByStation: ReadonlyMap<string, ReadonlyMap<string, number>>;
  restaurantsByOffer: ReadonlyMap<string, readonly Point[]>;
  rules: { radiusMetersInclusive: number; nearestLimitMetersExclusive: number };
}

export type SortOrder = "price_asc" | "price_desc";

export interface CatalogScope {
  brandIds?: readonly string[] | undefined;
  hiddenBrandIds?: readonly string[] | undefined;
  metro?: { stationId: string; expanded: boolean } | undefined;
}

export type CatalogOffersQuery = CatalogScope & { maxPrice: number; sort: SortOrder };

export type CatalogPageQuery = Omit<CatalogScope, "metro"> & {
  maxPrice: number;
  pageSize: number;
  menuPeriod: VkusnoMenuPeriod;
  sort?: SortOrder;
  filters: Omit<OfferFilters, "metro">;
};

export interface CatalogPage {
  offers: Offer[];
  brands: Array<Omit<Brand, "color"> & { color: string | null }>;
  additionalOffers: Offer[];
  loadedPriceSources: string[];
  priceCeiling: number;
  shownCount: number;
  hasMore: boolean;
  prepared?: { cards: CatalogCard[]; budgetCount: number; resultsCount: number };
}

export interface OfferPriceRangeQuery {
  budget: number;
  query?: string | undefined;
}

export interface CatalogBudgetStats {
  count: number;
  dataMode: CatalogDataMode;
}

export type EventName =
  | "catalog_opened"
  | "search_completed"
  | "offer_viewed"
  | "favorite_saved"
  | "favorite_removed"
  | "favorite_save_failed"
  | "offer_link_clicked"
  | "telegram_send_clicked"
  | "telegram_send_sent"
  | "telegram_send_already_sent"
  | "telegram_send_failed"
  | "filter_applied"
  | "filters_cleared";

export type CatalogDataMode = "demo" | "real" | "mixed";
export type AnalyticsFilter = { type: string; value?: string; active?: boolean };

/** Параметры событий каталога. Адаптеры всегда добавляют data_mode перед записью. */
export type EventParams = {
  catalog_opened: { page: "catalog"; data_mode?: CatalogDataMode };
  search_completed: {
    search_id: string;
    budget: number;
    sort: SortOrder;
    budget_results_count: number;
    results_count: number;
    active_filter_count: number;
    active_filters: AnalyticsFilter[];
    query_present: boolean;
    data_mode?: CatalogDataMode;
  };
  filter_applied: {
    type: "category" | "brand" | "hide_brand" | "soon" | "query" | "metro";
    value?: string;
    active: boolean;
    query_present?: boolean;
    search_id: string;
    results_count_after: number;
    active_filter_count: number;
    active_filters: AnalyticsFilter[];
    data_mode?: CatalogDataMode;
  };
  filters_cleared: {
    search_id: string;
    cleared_filter_count: number;
    results_count_after: number;
    active_filter_count: 0;
    data_mode?: CatalogDataMode;
  };
  offer_viewed: {
    offer_id: string;
    brand_id: string;
    price: number;
    source: string;
    search_id?: string;
    data_mode?: CatalogDataMode;
  };
  favorite_saved: {
    offer_id: string;
    brand_id: string;
    price: number;
    search_id?: string;
    data_mode?: CatalogDataMode;
  };
  favorite_removed: { offer_id: string; search_id?: string; data_mode?: CatalogDataMode };
  favorite_save_failed: {
    offer_id: string;
    error_code: string;
    search_id?: string;
    data_mode?: CatalogDataMode;
  };
  offer_link_clicked: {
    offer_id: string;
    brand_id: string;
    search_id?: string;
    data_mode?: CatalogDataMode;
  };
  telegram_send_clicked: TelegramEventBase;
  telegram_send_sent: TelegramEventBase;
  telegram_send_already_sent: TelegramEventBase;
  telegram_send_failed: TelegramEventBase & { error_code: string };
};

/** Общие поля событий отправки в Telegram. has_address — выбран ли адрес для маршрута. */
export type TelegramEventBase = {
  offer_id: string;
  brand_id: string;
  has_address: boolean;
  search_id?: string;
  data_mode?: CatalogDataMode;
};

export interface TelegramSendInput {
  offerId: string;
  /** Адрес ресторана для ссылки на маршрут. Без адреса сообщение уходит без маршрута. */
  address?: string;
  searchId?: string;
}

export type TelegramDeliveryStatus = "pending" | "sent" | "already_sent" | "error" | "uncertain" | "expired";
export type TelegramSendResult =
  | { status: "pending"; requestId: string; botUrl: string; expiresAt: string }
  | { status: "sent" | "already_sent" };

export type ApiErrorCode = "network" | "forbidden" | "not_found" | "unknown";

export class ApiError extends Error {
  code: ApiErrorCode;

  constructor(code: ApiErrorCode, message?: string) {
    super(message ?? code);
    this.name = "ApiError";
    this.code = code;
  }
}

export interface Api {
  /** Только действующие предложения (valid_to не в прошлом). */
  listOffers(p: CatalogOffersQuery, signal?: AbortSignal): Promise<Offer[]>;
  listCatalogPage?(
    p: CatalogPageQuery,
    previousPage?: CatalogPage,
    signal?: AbortSignal,
  ): Promise<CatalogPage>;
  listCatalogBrands(maxPrice: number, signal?: AbortSignal): Promise<Brand[]>;
  listCatalogBudgetOffers(
    maxPrice: number,
    minPriceExclusive?: number,
    signal?: AbortSignal,
  ): Promise<Offer[]>;
  findCheapestOfferPrice(
    menuPeriod: VkusnoMenuPeriod,
    signal?: AbortSignal,
  ): Promise<number | null>;
  /** null, если такой акции нет. */
  getOffer(
    id: string,
    metro?: string,
    metroWide?: boolean,
    menuPeriod?: VkusnoMenuPeriod,
    priceRange?: OfferPriceRangeQuery,
  ): Promise<Offer | null>;
  getMetroCatalog?(): Promise<MetroCatalog>;
  listFavorites(): Promise<FavoriteItem[]>;
  /** Идемпотентно. */
  addFavorite(offerId: string): Promise<void>;
  removeFavorite(offerId: string): Promise<void>;
  sendToTelegram?(input: TelegramSendInput, signal?: AbortSignal): Promise<TelegramSendResult>;
  getTelegramSendStatus?(requestId: string, signal?: AbortSignal): Promise<TelegramDeliveryStatus>;
  /** Не бросает ошибок и не блокирует интерфейс. */
  trackEvent<Name extends EventName>(
    name: Name,
    params: EventParams[Name] | Promise<EventParams[Name]>,
  ): Promise<void>;
}
