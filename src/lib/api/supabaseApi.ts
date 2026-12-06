import { getMenuOfferFamily, groupOffers, readOfferAddress, resolveOfferEmoji } from "../catalog";
import { DEFAULT_DATA_MODE, MAX_BUDGET } from "../config";
import { todayIso } from "../format";
import { findMetroStation, getStationOfferDistances } from "../metro";
import { isOfferInVkusnoMenu } from "../vkusnoMenu";
import { getSupabaseClient, getSupabaseUserId, supabaseError } from "./supabaseClient";
import {
  ApiError,
  type Api,
  type Brand,
  type FavoriteItem,
  type Offer,
  type SortOrder,
} from "./types";

const OFFER_COLUMNS = `
  id, title, price, old_price, composition, conditions, restrictions, city, channels,
  valid_from, valid_to, source_url, checked_at, is_demo, categories, emoji,
  brand:brands!inner(id, name, logo_url, official_url, color)
`;
const PAGE_SIZE = 500;
const CATALOG_PAGE_SIZE = 1000;
const CATALOG_PAGE_CONCURRENCY = 6;
const CHEAPEST_PAGE_SIZE = 100;
const SESSION_ID_KEY = "perekus.supabase.session_id";
let eventWriteQueue: Promise<void> = Promise.resolve();

type OfferRow = Omit<Offer, "brand" | "addresses" | "relatedOfferIds" | "menuVariantCount"> & {
  brand: Omit<Brand, "color"> & { color: string | null };
};
type FavoriteRow = { offer: OfferRow; saved_at: string };
type PageResult<Row> = {
  data: Row[] | null;
  error: { code: string; message: string } | null;
  status: number;
};
type ReadPage<Row> = (from: number, to: number) => PromiseLike<PageResult<Row>>;

function toOffer({ brand: { color, ...brand }, ...offer }: OfferRow): Offer {
  return {
    ...offer,
    emoji: resolveOfferEmoji(offer),
    brand: color === null ? brand : { ...brand, color },
  };
}

function pageRows<Row>({ data, error, status }: PageResult<Row>) {
  if (error) throw supabaseError(error, status);
  if (!data) throw new ApiError("unknown");
  return data;
}

async function readPages<Row>(
  read: ReadPage<Row>,
  pageSize = PAGE_SIZE,
  rows: Row[] = [],
): Promise<Row[]> {
  for (let offset = rows.length; ; offset += pageSize) {
    const data = pageRows(await read(offset, offset + pageSize - 1));
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function readCatalogPages<Row>(
  read: (
    from: number,
    to: number,
    count?: "exact",
  ) => PromiseLike<PageResult<Row> & { count: number | null }>,
): Promise<Row[]> {
  const first = await read(0, CATALOG_PAGE_SIZE - 1, "exact");
  const rows = [...pageRows(first)];

  // Фактический размер первой страницы учитывает серверный лимит на число строк.
  const pageSize = rows.length;
  if (pageSize === 0) return rows;
  if (first.count === null) return readPages(read, pageSize, rows);
  for (let offset = pageSize; offset < first.count;) {
    const batch = [];
    for (let index = 0; index < CATALOG_PAGE_CONCURRENCY && offset < first.count; index++) {
      batch.push(read(offset, offset + pageSize - 1));
      offset += pageSize;
    }
    const pages = await Promise.all(batch);
    for (const page of pages) rows.push(...pageRows(page));
  }
  return rows;
}

function activeCatalogQuery(maxPrice: number, sort: SortOrder, today: string, count?: "exact") {
  return getSupabaseClient()
    .from("offers")
    .select(OFFER_COLUMNS, count ? { count } : undefined)
    .lte("price", maxPrice)
    .or(`valid_from.is.null,valid_from.lte.${today}`)
    .or(`valid_to.is.null,valid_to.gte.${today}`)
    .order("price", { ascending: sort === "price_asc" })
    .order("id");
}

function getSessionId(): string {
  const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
  if (existing) return existing;
  const created = window.crypto.randomUUID();
  window.sessionStorage.setItem(SESSION_ID_KEY, created);
  return created;
}

async function getMetroCatalog() {
  return (await import("./metroCatalog")).metroCatalog;
}

export const supabaseApi: Api = {
  getMetroCatalog,

  async listOffers({ maxPrice, sort }, signal) {
    const today = todayIso();
    const rows = await readCatalogPages<OfferRow>((from, to, count) => {
      const query = activeCatalogQuery(maxPrice, sort, today, count);
      return (signal ? query.abortSignal(signal) : query)
        .range(from, to)
        .overrideTypes<OfferRow[], { merge: false }>();
    });
    return rows.map(toOffer);
  },

  async findCheapestOfferPrice(menuPeriod, signal) {
    const today = todayIso();
    for (let offset = 0; ; offset += CHEAPEST_PAGE_SIZE) {
      const query = activeCatalogQuery(MAX_BUDGET, "price_asc", today);
      const rows = pageRows(
        await (signal ? query.abortSignal(signal) : query)
          .range(offset, offset + CHEAPEST_PAGE_SIZE - 1)
          .overrideTypes<OfferRow[], { merge: false }>(),
      );
      const available = rows.map(toOffer).find((offer) => isOfferInVkusnoMenu(offer, menuPeriod));
      if (available) return available.price;
      if (rows.length < CHEAPEST_PAGE_SIZE) return null;
    }
  },

  async getOffer(id, metro, metroWide, menuPeriod) {
    const client = getSupabaseClient();
    const { data, error, status } = await client
      .from("offers")
      .select(OFFER_COLUMNS)
      .eq("id", id)
      .maybeSingle()
      .overrideTypes<OfferRow, { merge: false }>();
    if (error) throw supabaseError(error, status);
    if (!data) return null;

    const offer = toOffer(data);
    if (!readOfferAddress(offer)) {
      return !menuPeriod || isOfferInVkusnoMenu(offer, menuPeriod) ? offer : null;
    }

    const menuFamily = getMenuOfferFamily(offer);
    const related = await readPages<OfferRow>((from, to) => {
      const query = client
        .from("offers")
        .select(OFFER_COLUMNS)
        .eq("brand_id", offer.brand.id)
        .eq("price", offer.price)
        .eq("is_demo", false)
        .neq("id", id);

      return (menuFamily ? query : query.eq("source_url", offer.source_url))
        .order("id")
        .range(from, to)
        .overrideTypes<OfferRow[], { merge: false }>();
    });
    const candidates = [offer, ...related.map(toOffer)];
    const [card = offer] = groupOffers(candidates);
    const catalog = metro ? await getMetroCatalog() : undefined;
    const station = findMetroStation(catalog, metro);
    const nearby =
      catalog && station ? getStationOfferDistances(catalog, station.id, metroWide) : undefined;
    if (!nearby && !menuPeriod) return card;

    const groupIds = new Set(card.relatedOfferIds ?? [offer.id]);
    const [availableCard] = groupOffers(
      candidates.filter(
        (candidate) =>
          groupIds.has(candidate.id) &&
          (!nearby || nearby.has(candidate.id)) &&
          (!menuPeriod || isOfferInVkusnoMenu(candidate, menuPeriod)),
      ),
      nearby,
    );
    return availableCard ?? null;
  },

  async listFavorites() {
    const client = getSupabaseClient();
    const userId = await getSupabaseUserId();
    const rows = await readPages<FavoriteRow>((from, to) =>
      client
        .from("favorites")
        .select(`saved_at, offer:offers!inner(${OFFER_COLUMNS})`)
        .eq("user_id", userId)
        .order("saved_at", { ascending: false })
        .order("offer_id")
        .range(from, to)
        .overrideTypes<FavoriteRow[], { merge: false }>(),
    );
    return rows.map(({ offer, saved_at }): FavoriteItem => ({ offer: toOffer(offer), saved_at }));
  },

  async addFavorite(offerId) {
    const client = getSupabaseClient();
    const userId = await getSupabaseUserId();
    const { error, status } = await client
      .from("favorites")
      .upsert(
        { user_id: userId, offer_id: offerId },
        { onConflict: "user_id,offer_id", ignoreDuplicates: true },
      );
    if (error) throw supabaseError(error, status);
  },

  async removeFavorite(offerId) {
    const client = getSupabaseClient();
    const userId = await getSupabaseUserId();
    const { error, status } = await client
      .from("favorites")
      .delete()
      .eq("user_id", userId)
      .eq("offer_id", offerId);
    if (error) throw supabaseError(error, status);
  },

  async trackEvent(name, params) {
    const writeEvent = async () => {
      try {
        const client = getSupabaseClient();
        const userId = await getSupabaseUserId();
        await client.from("events").insert({
          user_id: userId,
          session_id: getSessionId(),
          name,
          params: { ...params, data_mode: params["data_mode"] ?? DEFAULT_DATA_MODE },
          is_test: import.meta.env.VITE_ANALYTICS_IS_TEST === "true",
        });
      } catch {
        // Analytics must never interrupt the UI.
      }
    };

    eventWriteQueue = eventWriteQueue.then(writeEvent, writeEvent);
    await eventWriteQueue;
  },
};
