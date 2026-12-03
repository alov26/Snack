export type Channel = "in_restaurant" | "app" | "delivery" | "takeaway";

export type Category = "burgers" | "rolls" | "pizza" | "chicken" | "drinks" | "combo";

export interface Brand {
  id: string;
  name: string;
  logo_url: string | null;
  official_url: string;
  color?: string;
}

export interface Offer {
  id: string;
  brand: Brand;
  title: string;
  /** Целые рубли. */
  price: number;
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
}

export interface FavoriteItem {
  offer: Offer;
  saved_at: string;
}

export type SortOrder = "price_asc" | "price_desc";

export type EventName =
  | "catalog_opened"
  | "search_completed"
  | "offer_viewed"
  | "favorite_saved"
  | "favorite_removed"
  | "favorite_save_failed"
  | "offer_link_clicked"
  | "filter_applied"
  | "filters_cleared";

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
  listOffers(p: { maxPrice: number; sort: SortOrder }): Promise<Offer[]>;
  /** null, если такой акции нет. */
  getOffer(id: string): Promise<Offer | null>;
  listFavorites(): Promise<FavoriteItem[]>;
  /** Идемпотентно. */
  addFavorite(offerId: string): Promise<void>;
  removeFavorite(offerId: string): Promise<void>;
  /** Не бросает ошибок и не блокирует интерфейс. */
  trackEvent(name: EventName, params?: Record<string, unknown>): Promise<void>;
}
