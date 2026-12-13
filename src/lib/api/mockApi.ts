import { MAX_BUDGET } from "../config";
import { listBrands } from "../filters";
import { todayIso } from "../format";
import { getMockOffers } from "./mockData";
import {
  ApiError,
  type Api,
  type CatalogDataMode,
  type EventName,
  type FavoriteItem,
  type Offer,
} from "./types";

const KEYS = {
  favorites: "perekus.favorites",
  events: "perekus.events",
  anonId: "perekus.anon_id",
  sessionId: "perekus.session_id",
} as const;

const MAX_STORED_EVENTS = 500;

/** Режимы для проверки состояний: добавьте к адресу ?simulate=error | save_error | slow | empty. */
type Simulate = "error" | "save_error" | "telegram_error" | "slow" | "empty";

interface StoredFavorite {
  offer_id: string;
  saved_at: string;
}

interface StoredEvent {
  id: string;
  user_id: string;
  session_id: string;
  name: EventName;
  params: Record<string, unknown> & { data_mode: CatalogDataMode };
  created_at: string;
  is_test: true;
}

function getSimulate(): Simulate | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("simulate");
  return value === "error" ||
    value === "save_error" ||
    value === "telegram_error" ||
    value === "slow" ||
    value === "empty"
    ? value
    : null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Имитирует сеть: задержка и, в режимах симуляции, ошибка. */
async function respond(kind: "read" | "write"): Promise<Simulate | null> {
  const mode = getSimulate();
  await wait(mode === "slow" ? 3000 : 300 + Math.floor(Math.random() * 401));
  if (mode === "error" || (mode === "save_error" && kind === "write")) {
    throw new ApiError("network", "Simulated network error");
  }
  return mode;
}

function storage(): Storage {
  if (typeof window === "undefined") throw new ApiError("unknown", "Storage is unavailable");
  try {
    return window.localStorage;
  } catch {
    throw new ApiError("unknown", "Storage is unavailable");
  }
}

function readList(key: string): unknown[] {
  const raw = storage().getItem(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isStoredFavorite(value: unknown): value is StoredFavorite {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record["offer_id"] === "string" && typeof record["saved_at"] === "string";
}

function readFavorites(): StoredFavorite[] {
  return readList(KEYS.favorites).filter(isStoredFavorite);
}

function writeFavorites(items: StoredFavorite[]): void {
  try {
    storage().setItem(KEYS.favorites, JSON.stringify(items));
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError("unknown", "Storage write failed");
  }
}

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

/** Анонимный ID сохраняется между посещениями и не заменяет ID сессии. */
function getAnonId(): string {
  const store = storage();
  const existing = store.getItem(KEYS.anonId);
  if (existing) return existing;
  const created = uuid();
  store.setItem(KEYS.anonId, created);
  return created;
}

/** Сессия совпадает по смыслу с Supabase: одна вкладка до её закрытия. */
function getSessionId(): string {
  if (typeof window === "undefined") throw new ApiError("unknown", "Storage is unavailable");
  try {
    const store = window.sessionStorage;
    const existing = store.getItem(KEYS.sessionId);
    if (existing) return existing;
    const created = uuid();
    store.setItem(KEYS.sessionId, created);
    return created;
  } catch {
    throw new ApiError("unknown", "Session storage is unavailable");
  }
}

function isActive(offer: Offer): boolean {
  return offer.valid_to === null || offer.valid_to >= todayIso();
}

const TELEGRAM_SENDS_KEY = "perekus.telegram_sends";

function readTelegramSends(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(TELEGRAM_SENDS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeTelegramSends(keys: string[]): void {
  try {
    window.localStorage.setItem(TELEGRAM_SENDS_KEY, JSON.stringify(keys));
  } catch {
    // Нет хранилища — повтор в заглушке просто не запомнится.
  }
}

export const mockApi: Api = {
  async listOffers({ maxPrice, sort, brandIds, hiddenBrandIds }) {
    const mode = await respond("read");
    if (mode === "empty") return [];
    const direction = sort === "price_asc" ? 1 : -1;
    return getMockOffers()
      .filter(
        (offer) =>
          isActive(offer) &&
          offer.price <= maxPrice &&
          (!brandIds?.length || brandIds.includes(offer.brand.id)) &&
          !hiddenBrandIds?.includes(offer.brand.id),
      )
      .sort((a, b) => (a.price - b.price) * direction);
  },

  async listCatalogBrands(maxPrice) {
    return listBrands(await mockApi.listOffers({ maxPrice, sort: "price_asc" }));
  },

  async listCatalogBudgetOffers(maxPrice, minPriceExclusive) {
    const offers = await mockApi.listOffers({ maxPrice, sort: "price_asc" });
    return minPriceExclusive === undefined
      ? offers
      : offers.filter(({ price }) => price > minPriceExclusive);
  },

  async findCheapestOfferPrice() {
    const offers = await mockApi.listOffers({ maxPrice: MAX_BUDGET, sort: "price_asc" });
    return offers[0]?.price ?? null;
  },

  async getOffer(id) {
    await respond("read");
    return getMockOffers().find((offer) => offer.id === id) ?? null;
  },

  async listFavorites() {
    await respond("read");
    const offers = getMockOffers();
    const items: FavoriteItem[] = [];
    for (const stored of readFavorites()) {
      const offer = offers.find((candidate) => candidate.id === stored.offer_id);
      if (offer) items.push({ offer, saved_at: stored.saved_at });
    }
    return items.sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  },

  async addFavorite(offerId) {
    await respond("write");
    if (!getMockOffers().some((offer) => offer.id === offerId)) {
      throw new ApiError("not_found", "Offer not found");
    }
    const favorites = readFavorites();
    if (favorites.some((item) => item.offer_id === offerId)) return;
    writeFavorites([...favorites, { offer_id: offerId, saved_at: new Date().toISOString() }]);
  },

  async removeFavorite(offerId) {
    await respond("write");
    writeFavorites(readFavorites().filter((item) => item.offer_id !== offerId));
  },

  async sendToTelegram({ offerId, address }) {
    const mode = await respond("write");
    if (mode === "telegram_error") throw new ApiError("network", "Simulated Telegram error");
    if (!getMockOffers().some((offer) => offer.id === offerId)) {
      throw new ApiError("not_found", "Offer not found");
    }
    // Ключ повтора как на сервере: акция + адрес + день.
    const key = [offerId, address ?? "", new Date().toISOString().slice(0, 10)].join("|");
    const sent = readTelegramSends();
    if (sent.includes(key)) return { status: "already_sent" };
    writeTelegramSends([...sent, key]);
    return { status: "sent" };
  },

  async trackEvent(name, params) {
    try {
      const resolved = await params;
      const anonId = getAnonId();
      const event: StoredEvent = {
        id: uuid(),
        user_id: anonId,
        session_id: getSessionId(),
        name,
        params: { ...resolved, data_mode: resolved.data_mode ?? "demo" },
        created_at: new Date().toISOString(),
        is_test: true,
      };
      const events = [...readList(KEYS.events), event].slice(-MAX_STORED_EVENTS);
      storage().setItem(KEYS.events, JSON.stringify(events));
      console.debug("[perekus:event]", name, resolved);
    } catch {
      // Аналитика никогда не должна ломать интерфейс.
    }
  },
};
