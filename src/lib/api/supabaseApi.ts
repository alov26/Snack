import {
  buildCatalogCards,
  getDodoProductSlug,
  getMenuOfferFamily,
  groupOffers,
  readComboPortion,
  readOfferAddress,
  resolveOfferEmoji,
} from "../catalog";
import { DEFAULT_DATA_MODE, MAX_BUDGET } from "../config";
import { filterOffers } from "../filters";
import { todayIso } from "../format";
import { findMetroStation, getStationOfferDistances } from "../metro";
import { isOfferInVkusnoMenu, VKUSNO_BRAND_ID } from "../vkusnoMenu";
import { getSupabaseClient, getSupabaseUserId, supabaseError } from "./supabaseClient";
import {
  ApiError,
  type Api,
  type Brand,
  type CatalogDataMode,
  type CatalogScope,
  type FavoriteItem,
  type Offer,
  type SortOrder,
} from "./types";

const BRAND_COLUMNS = "id, name, logo_url, official_url, color";
const BUDGET_STATS_COLUMNS =
  "id, brand_id, title, price, composition, conditions, restrictions, city, channels, valid_from, valid_to, source_url, is_demo, categories";
const OFFER_COLUMNS = `
  id, title, price, old_price, composition, conditions, restrictions, city, channels,
  valid_from, valid_to, source_url, checked_at, is_demo, categories, emoji,
  brand:brands!inner(${BRAND_COLUMNS})
`;
const PAGE_SIZE = 500;
const CATALOG_PAGE_SIZE = 1000;
const CATALOG_PAGE_CONCURRENCY = 6;
const CHEAPEST_PAGE_SIZE = 100;
const FIRST_PAGE_START_PRICE = 150;
const NEXT_PAGE_START_PRICE_STEP = 25;
// Leave room for the SELECT, price, dates and other filters in the GET URL.
const METRO_IDS_QUERY_BYTES = 5_500;
const SESSION_ID_KEY = "perekus.supabase.session_id";
const SESSION_DATA_MODE_KEY = "perekus.supabase.session_data_mode";
const DATA_MODE_TIMEOUT_MS = 4_000;
let eventWriteQueue: Promise<void> = Promise.resolve();

type BrandRow = Omit<Brand, "color"> & { color: string | null };
type OfferRow = Omit<Offer, "brand" | "addresses" | "relatedOfferIds" | "menuVariantCount"> & {
  brand: BrandRow;
};
type BudgetStatsRow = Omit<OfferRow, "brand" | "emoji" | "old_price" | "checked_at"> & {
  brand_id: string;
};
type FavoriteRow = { offer: OfferRow; saved_at: string };
type PageResult<Row> = {
  data: Row[] | null;
  error: { code: string; message: string } | null;
  status: number;
};
type ReadPage<Row> = (from: number, to: number) => PromiseLike<PageResult<Row>>;

function toBrand({ color, ...brand }: BrandRow): Brand {
  return color === null ? brand : { ...brand, color };
}

function toOffer({ brand, ...offer }: OfferRow): Offer {
  return {
    ...offer,
    emoji: resolveOfferEmoji(offer),
    brand: toBrand(brand),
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

function activeCatalogQuery(
  maxPrice: number,
  sort: SortOrder,
  today: string,
  count?: "exact",
  columns = OFFER_COLUMNS,
) {
  return getSupabaseClient()
    .from("offers")
    .select(columns, count ? { count } : undefined)
    .lte("price", maxPrice)
    .or(`valid_from.is.null,valid_from.lte.${today}`)
    .or(`valid_to.is.null,valid_to.gte.${today}`)
    .order("price", { ascending: sort === "price_asc" })
    .order("id");
}

function scopedCatalogQuery(
  maxPrice: number,
  sort: SortOrder,
  today: string,
  { brandIds, hiddenBrandIds }: CatalogScope,
  count?: "exact",
) {
  const query = activeCatalogQuery(maxPrice, sort, today, count);
  if (brandIds?.length) query.in("brand_id", brandIds);
  if (hiddenBrandIds?.length) {
    query.not("brand_id", "in", `(${hiddenBrandIds.map((id) => JSON.stringify(id)).join(",")})`);
  }
  return query;
}

function metroIdBatches(ids: Iterable<string>): string[][] {
  const batches: string[][] = [];
  let batch: string[] = [];
  let bytes = 0;
  for (const id of ids) {
    // Include encoded commas and optional quotes used by the PostgREST in filter.
    const itemBytes = encodeURIComponent(id).length + 9;
    if (batch.length > 0 && bytes + itemBytes > METRO_IDS_QUERY_BYTES) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    batch.push(id);
    bytes += itemBytes;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

function getSessionId(): string {
  const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
  if (existing) return existing;
  const created = window.crypto.randomUUID();
  window.sessionStorage.setItem(SESSION_ID_KEY, created);
  return created;
}

async function getSessionDataMode(legacySession: boolean): Promise<CatalogDataMode> {
  const stored = window.sessionStorage.getItem(SESSION_DATA_MODE_KEY);
  if (stored === "real" || stored === "demo" || stored === "mixed") return stored;

  let mode = DEFAULT_DATA_MODE;
  if (!legacySession) {
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), DATA_MODE_TIMEOUT_MS);
    const today = todayIso();
    const findOffer = (demo: boolean) =>
      activeCatalogQuery(MAX_BUDGET, "price_asc", today, undefined, "id")
        .eq("is_demo", demo)
        .limit(1)
        .abortSignal(request.signal);
    try {
      const [demo, real] = await Promise.all([findOffer(true), findOffer(false)]);
      if (demo.data?.length && real.data?.length) mode = "mixed";
      else if (demo.data?.length && !real.error) mode = "demo";
      else if (real.data?.length && !demo.error) mode = "real";
    } finally {
      clearTimeout(timer);
    }
  }

  // The dashboard joins all steps in a session on this value.
  window.sessionStorage.setItem(SESSION_DATA_MODE_KEY, mode);
  return mode;
}

async function getMetroCatalog() {
  return (await import("./metroCatalog")).metroCatalog;
}

export const supabaseApi: Api & Required<Pick<Api, "listCatalogPage">> = {
  getMetroCatalog,

  async listOffers({ maxPrice, sort, brandIds, hiddenBrandIds, metro }, signal) {
    const today = todayIso();
    const readOffers = (ids?: string[]) =>
      readCatalogPages<OfferRow>((from, to, count) => {
        const query = scopedCatalogQuery(
          maxPrice,
          sort,
          today,
          { brandIds, hiddenBrandIds },
          count,
        );
        if (ids) query.in("id", ids);
        return (signal ? query.abortSignal(signal) : query)
          .range(from, to)
          .overrideTypes<OfferRow[], { merge: false }>();
      });

    if (!metro) return (await readOffers()).map(toOffer);

    const catalog = await getMetroCatalog();
    const distances = getStationOfferDistances(catalog, metro.stationId, metro.expanded);
    const batches = metroIdBatches(distances.keys());
    const rows: OfferRow[] = [];
    for (let offset = 0; offset < batches.length; offset += CATALOG_PAGE_CONCURRENCY) {
      const pages = await Promise.all(
        batches.slice(offset, offset + CATALOG_PAGE_CONCURRENCY).map(readOffers),
      );
      for (const page of pages) rows.push(...page);
    }
    const direction = sort === "price_asc" ? 1 : -1;
    rows.sort(
      (a, b) => (a.price - b.price) * direction || (a.id < b.id ? -1 : Number(a.id > b.id)),
    );
    return rows.map(toOffer);
  },

  async listCatalogPage({ maxPrice, pageSize, filters, menuPeriod, ...scope }, previous, signal) {
    const today = todayIso();
    const offers = [...(previous?.offers ?? [])];
    const readRange = (minPrice: number, maxPrice: number, families: readonly string[] = []) =>
      readCatalogPages<OfferRow>((from, to, count) => {
        const query = scopedCatalogQuery(maxPrice, "price_asc", today, scope, count).gt(
          "price",
          minPrice,
        );
        if (families.length > 0) {
          query
            .eq("brand_id", VKUSNO_BRAND_ID)
            .or(families.map((family) => `source_url.like.*/${family}-*-sht-kombo*`).join(","));
        }
        return (signal ? query.abortSignal(signal) : query)
          .range(from, to)
          .overrideTypes<OfferRow[], { merge: false }>();
      });

    const buildCards = () =>
      buildCatalogCards(
        filterOffers(
          offers.filter((offer) => isOfferInVkusnoMenu(offer, menuPeriod)),
          filters,
        ),
      );
    const previousCount = previous?.shownCount ?? 0;
    const targetCount = previousCount + pageSize;
    let priceCeiling = previous?.priceCeiling ?? -1;
    let step = previous ? NEXT_PAGE_START_PRICE_STEP : FIRST_PAGE_START_PRICE;
    let cards = buildCards();
    while (cards.length < targetCount && priceCeiling < maxPrice) {
      const nextCeiling = Math.min(maxPrice, Math.max(0, priceCeiling) + step);
      const rows = await readRange(priceCeiling, nextCeiling);
      offers.push(...rows.map(toOffer));
      if (priceCeiling >= 0) step *= 2;
      priceCeiling = nextCeiling;
      cards = buildCards();
    }

    // Same-price address rows are loaded together. Only portions can also have a higher price.
    const loadedComboFamilies = new Set(previous?.loadedComboFamilies);
    const additionalPortions = (previous?.additionalPortions ?? []).filter(
      ({ price }) => price > priceCeiling,
    );
    if (priceCeiling < maxPrice) {
      const families = new Set(
        cards.slice(previousCount, targetCount).flatMap(({ offer }) => {
          const portion = readComboPortion(offer);
          return portion && !loadedComboFamilies.has(portion.family) ? [portion.family] : [];
        }),
      );
      if (families.size > 0) {
        const variants = await readRange(priceCeiling, maxPrice, [...families]);
        additionalPortions.push(...variants.map(toOffer));
        for (const family of families) loadedComboFamilies.add(family);
      }
    }

    return {
      offers,
      additionalPortions,
      loadedComboFamilies: [...loadedComboFamilies],
      priceCeiling,
      shownCount: Math.min(targetCount, cards.length),
      hasMore: cards.length > targetCount || priceCeiling < maxPrice,
    };
  },

  async listCatalogBrands(maxPrice, signal) {
    const today = todayIso();
    const rows = await readPages<BrandRow>((from, to) => {
      const query = getSupabaseClient()
        .from("brands")
        .select(`${BRAND_COLUMNS}, offers!inner()`)
        .lte("offers.price", maxPrice)
        .or(`valid_from.is.null,valid_from.lte.${today}`, { referencedTable: "offers" })
        .or(`valid_to.is.null,valid_to.gte.${today}`, { referencedTable: "offers" })
        .limit(1, { referencedTable: "offers" })
        .order("id")
        .range(from, to);
      return (signal ? query.abortSignal(signal) : query).overrideTypes<
        BrandRow[],
        { merge: false }
      >();
    });
    return rows.map(toBrand).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },

  async listCatalogBudgetOffers(maxPrice, minPriceExclusive, signal) {
    const today = todayIso();
    const rows = await readCatalogPages<BudgetStatsRow>((from, to, count) => {
      const query = activeCatalogQuery(maxPrice, "price_asc", today, count, BUDGET_STATS_COLUMNS);
      if (minPriceExclusive !== undefined) query.gt("price", minPriceExclusive);
      return (signal ? query.abortSignal(signal) : query)
        .range(from, to)
        .overrideTypes<BudgetStatsRow[], { merge: false }>();
    });
    // The grouping rules only use the brand ID and the fields in BUDGET_STATS_COLUMNS.
    return rows.map(({ brand_id, ...row }) => ({
      ...row,
      brand: { id: brand_id, name: "", logo_url: null, official_url: "" },
      emoji: null,
      old_price: null,
      checked_at: "",
    }));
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
    const dodoProduct = getDodoProductSlug(offer);
    const related = await readPages<OfferRow>((from, to) => {
      const query = client
        .from("offers")
        .select(OFFER_COLUMNS)
        .eq("brand_id", offer.brand.id)
        .eq("price", offer.price)
        .eq("is_demo", false)
        .neq("id", id);

      if (dodoProduct) query.like("source_url", `https://dodopizza.ru/%/product/${dodoProduct}`);
      else if (!menuFamily) query.eq("source_url", offer.source_url);

      return query.order("id").range(from, to).overrideTypes<OfferRow[], { merge: false }>();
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
    // Reserve the event's place immediately, even if its search counts are still loading.
    const payload = Promise.resolve(params).catch(() => null);
    const occurredAt = new Date().toISOString();
    const writeEvent = async () => {
      try {
        const resolved = await payload;
        if (resolved === null) return;
        const client = getSupabaseClient();
        // Existing tabs may have sent catalog_opened under the build's configured mode.
        const legacySession =
          name !== "catalog_opened" &&
          Boolean(window.sessionStorage.getItem(SESSION_ID_KEY)) &&
          window.sessionStorage.getItem("perekus.catalog_opened") === "true";
        const sessionId = getSessionId();
        const [userId, dataMode] = await Promise.all([
          getSupabaseUserId(),
          getSessionDataMode(legacySession),
        ]);
        await client.from("events").insert({
          user_id: userId,
          session_id: sessionId,
          name,
          params: {
            ...resolved,
            ...(resolved.data_mode && resolved.data_mode !== dataMode
              ? { event_data_mode: resolved.data_mode }
              : {}),
            client_occurred_at: occurredAt,
            data_mode: dataMode,
          },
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
