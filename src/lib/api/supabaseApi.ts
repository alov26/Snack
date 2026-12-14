import {
  buildCatalogCards,
  getDodoProductSlug,
  getMenuOfferFamily,
  getRosticsCouponSources,
  groupOffers,
  readComboPortion,
  readOfferAddress,
  resolveOfferEmoji,
} from "../catalog";
import {
  ENDING_SOON_DAYS,
  MAX_BUDGET,
  USE_PREPARED_CATALOG,
  USE_TEAM_CATALOG_VIEW,
} from "../config";
import { filterOffers } from "../filters";
import { todayIso } from "../format";
import { findMetroStation, getStationOfferDistances } from "../metro";
import { isOfferInVkusnoMenu } from "../vkusnoMenu";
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
const CARD_OFFER_COLUMNS =
  "id, title, price, old_price, composition, conditions, restrictions, city, channels, valid_from, valid_to, source_url, checked_at, is_demo, categories, emoji";
const OFFER_COLUMNS = `${CARD_OFFER_COLUMNS}, brand:brands!inner(${BRAND_COLUMNS})`;
const PAGE_SIZE = 500;
const CATALOG_PAGE_SIZE = 1000;
const CATALOG_PAGE_CONCURRENCY = 6;
const CHEAPEST_PAGE_SIZE = 100;
const FIRST_PAGE_START_PRICE = 275;
const NEXT_PAGE_START_PRICE_STEP = 100;
const HIDDEN_SAUCE_SOURCE = "https://dodopizza.ru/*/product/2-sousa";
const CATALOG_OFFERS = USE_TEAM_CATALOG_VIEW ? "snack_catalog_preview_offers" : "offers";
// Leave room for the SELECT, price, dates and other filters in the GET URL.
const CATALOG_FILTER_QUERY_BYTES = 5_500;
const SESSION_ID_KEY = "perekus.supabase.session_id";
const SESSION_DATA_MODE_KEY = "perekus.supabase.session_data_mode";
let eventWriteQueue: Promise<void> = Promise.resolve();

type BrandRow = Omit<Brand, "color"> & { color: string | null };
type OfferRow = Omit<
  Offer,
  "brand" | "addresses" | "addressCount" | "relatedOfferIds" | "menuVariantCount" | "priceRange"
> & {
  brand: BrandRow;
};
type CatalogPageRow = Omit<OfferRow, "brand"> & { brand_id: string };
type BudgetStatsRow = Omit<CatalogPageRow, "emoji" | "old_price" | "checked_at">;
type FavoriteRow = { offer: OfferRow; saved_at: string };
type PreparedOfferRow = OfferRow & Pick<Offer, "addressCount" | "relatedOfferIds" | "priceRange">;
type PreparedCatalogResponse = {
  budgetCount: number;
  resultsCount: number;
  cards: {
    offer: PreparedOfferRow;
    addressCount: number;
    combo?: {
      family: "stripsy" | "naggetsy";
      portions: { quantity: number; offers: PreparedOfferRow[] }[];
    };
  }[];
};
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
    .from(CATALOG_OFFERS)
    .select(columns, count ? { count } : undefined)
    .eq("is_demo", false)
    .not("source_url", "like", HIDDEN_SAUCE_SOURCE)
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
  columns?: string,
) {
  const query = activeCatalogQuery(maxPrice, sort, today, count, columns);
  if (brandIds?.length) query.in("brand_id", brandIds);
  if (hiddenBrandIds?.length) {
    query.not("brand_id", "in", `(${hiddenBrandIds.map((id) => JSON.stringify(id)).join(",")})`);
  }
  return query;
}

function catalogFilterBatches(filters: Iterable<string>): string[][] {
  const batches: string[][] = [];
  let batch: string[] = [];
  let bytes = 0;
  for (const filter of filters) {
    // Include encoded commas and optional quotes used by the PostgREST in filter.
    const itemBytes = encodeURIComponent(filter).length + 9;
    if (batch.length > 0 && bytes + itemBytes > CATALOG_FILTER_QUERY_BYTES) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    batch.push(filter);
    bytes += itemBytes;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

function priceSource(offer: Offer): { operator: "eq" | "like"; value: string } {
  const dodoProduct = getDodoProductSlug(offer);
  if (dodoProduct) {
    return { operator: "like", value: `https://dodopizza.ru/*/product/${dodoProduct}` };
  }
  const portionFamily = readComboPortion(offer)?.family;
  if (portionFamily) {
    return { operator: "like", value: `*/${portionFamily}-*-sht-kombo*` };
  }
  const menuFamily = getMenuOfferFamily(offer);
  return menuFamily
    ? { operator: "like", value: `*/kombo-obed_2/${menuFamily}*` }
    : { operator: "eq", value: offer.source_url };
}

function priceSourceFilter(offer: Offer): string {
  const couponSources = getRosticsCouponSources(offer);
  const { operator, value } = priceSource(offer);
  const criteria = [
    `brand_id.eq.${JSON.stringify(offer.brand.id)}`,
    couponSources
      ? `source_url.in.(${couponSources.map((url) => JSON.stringify(url)).join(",")})`
      : `source_url.${operator}.${JSON.stringify(value)}`,
  ];
  // These sources are chain menus. A number in the product title narrows the candidates
  // without excluding any title that can match the grouping key.
  const titleNumber = offer.title.match(/\d+/u)?.[0];
  if (offer.brand.id === "brand-burger-king" && titleNumber) {
    criteria.push(`title.like.*${titleNumber}*`);
  }
  return `and(${criteria.join(",")})`;
}

function getSessionId(): string {
  const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
  if (existing) return existing;
  const created = window.crypto.randomUUID();
  window.sessionStorage.setItem(SESSION_ID_KEY, created);
  return created;
}

function getSessionDataMode(): CatalogDataMode {
  // Keep existing sessions connected to the events recorded before demo offers were hidden.
  const stored = window.sessionStorage.getItem(SESSION_DATA_MODE_KEY);
  if (stored === "real" || stored === "demo" || stored === "mixed") return stored;
  window.sessionStorage.setItem(SESSION_DATA_MODE_KEY, "real");
  return "real";
}

async function invokeTelegram(body: Record<string, unknown>, signal?: AbortSignal) {
  await getSupabaseUserId();
  const { data, error } = await getSupabaseClient().functions.invoke<{
    status?: unknown;
    request_id?: unknown;
    bot_url?: unknown;
    expires_at?: unknown;
  }>("telegram-send", { body, ...(signal ? { signal } : {}) });
  if (error) throw new ApiError("network", error.message);
  return data;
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
    const batches = catalogFilterBatches(distances.keys());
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

  async listCatalogPage(
    { maxPrice, pageSize, filters, menuPeriod, sort, ...scope },
    previous,
    signal,
  ) {
    const today = todayIso();
    if (USE_PREPARED_CATALOG && menuPeriod === "regular") {
      const offset = previous?.shownCount ?? 0;
      const query = getSupabaseClient().rpc("snack_prepared_catalog_page", {
        p_budget: maxPrice,
        p_date: today,
        p_desc: sort === "price_desc",
        p_offset: offset,
        p_limit: pageSize,
        p_brands: filters.brands.map((slug) => `brand-${slug}`),
        p_hidden: filters.hiddenBrands.map((slug) => `brand-${slug}`),
        p_categories: filters.categories,
        p_query: filters.query.trim(),
        p_soon_days: filters.soon ? ENDING_SOON_DAYS : null,
      });
      const { data: result, error, status } = await (signal ? query.abortSignal(signal) : query);
      if (error) throw supabaseError(error, status);
      const data = result as unknown as PreparedCatalogResponse | null;
      if (!Array.isArray(data?.cards)) throw new ApiError("unknown");
      const cards = data.cards.map(({ offer, addressCount, combo }) => ({
        offer: toOffer(offer),
        addressCount,
        distanceMeters: undefined,
        ...(combo
          ? {
              combo: {
                family: combo.family,
                portions: combo.portions.map(({ quantity, offers }) => ({
                  quantity,
                  offers: offers.map(toOffer),
                })),
              },
            }
          : {}),
      }));
      const shownCount = offset + cards.length;
      return {
        offers: [],
        brands: [],
        additionalOffers: [],
        loadedPriceSources: [],
        priceCeiling: maxPrice,
        shownCount,
        hasMore: shownCount < data.resultsCount && cards.length > 0,
        prepared: { ...data, cards: [...(previous?.prepared?.cards ?? []), ...cards] },
      };
    }
    const offers = [...(previous?.offers ?? [])];
    const readBrands = () => {
      const query = getSupabaseClient().from("brands").select(BRAND_COLUMNS);
      return (signal ? query.abortSignal(signal) : query)
        .overrideTypes<BrandRow[], { merge: false }>()
        .then(pageRows);
    };
    const brands = previous ? Promise.resolve(previous.brands) : readBrands();
    const brandById = brands.then((rows) => new Map(rows.map((brand) => [brand.id, brand])));
    const readRange = async (
      minPrice: number,
      maxPrice: number,
      sources: readonly string[] = [],
    ) => {
      const reads = readCatalogPages<CatalogPageRow>((from, to, count) => {
        const query = scopedCatalogQuery(
          maxPrice,
          "price_asc",
          today,
          scope,
          count,
          `${CARD_OFFER_COLUMNS}, brand_id`,
        ).gt("price", minPrice);
        if (sources.length > 0) query.or(sources.join(","));
        return (signal ? query.abortSignal(signal) : query)
          .range(from, to)
          .overrideTypes<CatalogPageRow[], { merge: false }>();
      });
      const [rows, byId] = await Promise.all([reads, brandById]);
      return rows.flatMap(({ brand_id, ...row }) => {
        const brand = byId.get(brand_id);
        return brand ? [{ ...row, brand: toBrand(brand) }] : [];
      });
    };

    const buildCards = () =>
      buildCatalogCards(
        filterOffers(
          offers.filter((offer) => isOfferInVkusnoMenu(offer, menuPeriod)),
          filters,
        ),
        undefined,
        true,
      );
    const previousCount = previous?.shownCount ?? 0;
    const targetCount = previousCount + pageSize;
    let priceCeiling = previous?.priceCeiling ?? -1;
    let step = previous ? NEXT_PAGE_START_PRICE_STEP : FIRST_PAGE_START_PRICE;
    let cards = buildCards();
    while (cards.length < targetCount && priceCeiling < maxPrice) {
      const nextCeiling = Math.min(maxPrice, Math.max(0, priceCeiling) + step);
      const rows = await readRange(priceCeiling, nextCeiling);
      offers.push(...rows);
      if (priceCeiling >= 0) step *= 2;
      priceCeiling = nextCeiling;
      cards = buildCards();
    }

    // Fill the visible groups above the price window without loading unrelated products.
    const loadedPriceSources = new Set(previous?.loadedPriceSources);
    const additionalOffers = new Map(
      (previous?.additionalOffers ?? [])
        .filter(({ price }) => price > priceCeiling)
        .map((offer) => [offer.id, offer]),
    );
    if (priceCeiling < maxPrice) {
      const sources = new Set<string>();
      for (const { offer } of cards.slice(previousCount, targetCount)) {
        if (!offer.addresses?.length) continue;
        const source = priceSourceFilter(offer);
        if (!loadedPriceSources.has(source)) sources.add(source);
      }
      for (const batch of catalogFilterBatches(sources)) {
        const rows = await readRange(priceCeiling, maxPrice, batch);
        for (const row of rows) additionalOffers.set(row.id, row);
        for (const source of batch) loadedPriceSources.add(source);
      }
    }

    return {
      offers,
      brands: await brands,
      additionalOffers: [...additionalOffers.values()].sort((a, b) => a.price - b.price),
      loadedPriceSources: [...loadedPriceSources],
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
        .eq("offers.is_demo", false)
        .not("offers.source_url", "like", HIDDEN_SAUCE_SOURCE)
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

  async getOffer(id, metro, metroWide, menuPeriod, priceRange) {
    const client = getSupabaseClient();
    const { data, error, status } = await client
      .from(CATALOG_OFFERS)
      .select(OFFER_COLUMNS)
      .eq("id", id)
      .eq("is_demo", false)
      .not("source_url", "like", HIDDEN_SAUCE_SOURCE)
      .maybeSingle()
      .overrideTypes<OfferRow, { merge: false }>();
    if (error) throw supabaseError(error, status);
    if (!data) return null;

    const offer = toOffer(data);
    if (!readOfferAddress(offer)) {
      return !menuPeriod || isOfferInVkusnoMenu(offer, menuPeriod) ? offer : null;
    }

    const range = metro ? undefined : priceRange;
    const couponSources = getRosticsCouponSources(offer);
    const { operator, value } = priceSource(offer);
    const related = await readPages<OfferRow>((from, to) => {
      const query = client
        .from(CATALOG_OFFERS)
        .select(OFFER_COLUMNS)
        .eq("brand_id", offer.brand.id)
        .eq("is_demo", false)
        .not("source_url", "like", HIDDEN_SAUCE_SOURCE)
        .neq("id", id);

      if (range) query.lte("price", range.budget);
      else query.eq("price", offer.price);
      if (couponSources) {
        query.in("source_url", couponSources);
      } else if (range || operator === "eq" || getDodoProductSlug(offer)) {
        query.filter("source_url", operator, value);
      }

      return query.order("id").range(from, to).overrideTypes<OfferRow[], { merge: false }>();
    });
    const relatedOffers = related.map(toOffer);
    const candidates = [
      offer,
      ...(range?.query
        ? filterOffers(relatedOffers, {
            query: range.query,
            categories: [],
            brands: [],
            hiddenBrands: [],
            soon: false,
          })
        : relatedOffers),
    ];
    const [card = offer] = groupOffers(candidates, undefined, Boolean(range));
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
      Boolean(range),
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
        .eq("offer.is_demo", false)
        .not("offer.source_url", "like", HIDDEN_SAUCE_SOURCE)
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

  async sendToTelegram({ offerId, address, searchId }, signal) {
    const data = await invokeTelegram(
      {
        action: "create",
        offer_id: offerId,
        address,
        search_id: searchId,
        session_id: getSessionId(),
        data_mode: getSessionDataMode(),
        is_test: import.meta.env.VITE_ANALYTICS_IS_TEST === "true" || import.meta.env.DEV,
      },
      signal,
    );
    if (
      data?.status !== "pending" ||
      typeof data.request_id !== "string" ||
      typeof data.bot_url !== "string" ||
      !/^https:\/\/t\.me\/[A-Za-z0-9_]+\?start=[a-f0-9]{32}$/u.test(data.bot_url) ||
      typeof data.expires_at !== "string" ||
      !Number.isFinite(Date.parse(data.expires_at))
    ) {
      throw new ApiError("unknown");
    }
    return {
      status: "pending",
      requestId: data.request_id,
      botUrl: data.bot_url,
      expiresAt: data.expires_at,
    };
  },

  async getTelegramSendStatus(requestId, signal) {
    const data = await invokeTelegram({ action: "status", request_id: requestId }, signal);
    const status = data?.status;
    if (
      status === "pending" ||
      status === "sent" ||
      status === "already_sent" ||
      status === "error" ||
      status === "uncertain" ||
      status === "expired"
    )
      return status;
    throw new ApiError("unknown");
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
        const userId = await getSupabaseUserId();
        const sessionId = getSessionId();
        const dataMode = getSessionDataMode();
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
          // События из предпросмотра и локального запуска не попадают в боевую аналитику.
          is_test: import.meta.env.VITE_ANALYTICS_IS_TEST === "true" || import.meta.env.DEV,
        });
      } catch {
        // Analytics must never interrupt the UI.
      }
    };

    eventWriteQueue = eventWriteQueue.then(writeEvent, writeEvent);
    await eventWriteQueue;
  },
};
