import { createClient } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { catalogBudgetOffersOptions, useOffers } from "@/hooks/useOffers";
import { api, type EventParams, type SortOrder } from "@/lib/api";
import { getMockOffers } from "@/lib/api/mockData";
import { readCatalogPages, supabaseApi } from "@/lib/api/supabaseApi";
import * as supabaseClient from "@/lib/api/supabaseClient";
import { buildCatalogCards } from "@/lib/catalog";
import { getStationOfferDistances } from "@/lib/metro";

it("reads the whole catalog in order with bounded concurrency and a smaller server limit", async () => {
  const values = Array.from({ length: 2351 }, (_, index) => index);
  let inFlight = 0;
  let peak = 0;
  const read = vi.fn(async (from: number, to: number, count?: "exact") => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    await Promise.resolve();
    inFlight--;
    return {
      data: values.slice(from, Math.min(to + 1, from + 300)),
      error: null,
      status: 200,
      count: count === "exact" ? values.length : null,
    };
  });

  expect(await readCatalogPages(read)).toEqual(values);
  expect(read.mock.calls.map(([from]) => from)).toEqual([0, 300, 600, 900, 1200, 1500, 1800, 2100]);
  expect(peak).toBe(6);
});

it("continues through every page if an exact count is missing", async () => {
  const values = [1, 2, 3, 4, 5];
  const result = await readCatalogPages((from, to) =>
    Promise.resolve({
      data: values.slice(from, Math.min(to + 1, from + 2)),
      error: null,
      status: 200,
      count: null,
    }),
  );
  expect(result).toEqual(values);
});

it("changes sort order without fetching the same budget again", async () => {
  const [sample] = getMockOffers();
  if (!sample) throw new Error("Missing mock offer");
  const ascending = [
    { ...sample, id: "a", price: 100 },
    { ...sample, id: "b", price: 200 },
    { ...sample, id: "c", price: 200 },
  ];
  const list = vi.spyOn(api, "listOffers").mockResolvedValue(ascending);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, rerender, unmount } = renderHook(
    ({ sort }: { sort: SortOrder }) => useOffers({ maxPrice: 300, sort }),
    { wrapper, initialProps: { sort: "price_asc" } },
  );
  try {
    await waitFor(() => expect(result.current.data).toEqual(ascending));
    rerender({ sort: "price_desc" });
    expect(result.current.data?.map(({ id }) => id)).toEqual(["b", "c", "a"]);
    expect(list).toHaveBeenCalledTimes(1);
  } finally {
    unmount();
    client.clear();
    list.mockRestore();
  }
});

it("filters price, selected and hidden brands, and metro IDs on every catalog request", async () => {
  const requests: URL[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push(url);
    return new Response("[]", { headers: { "content-range": "*/0" } });
  });
  const client = createClient("https://example.com", "test-key", {
    global: { fetch },
    auth: { persistSession: false },
  });
  const clientSpy = vi.spyOn(supabaseClient, "getSupabaseClient").mockReturnValue(client);
  try {
    const metro = { stationId: "5.104", expanded: true };
    const catalog = await supabaseApi.getMetroCatalog!();
    const expectedIds = getStationOfferDistances(catalog, metro.stationId, metro.expanded);
    expect(
      await supabaseApi.listOffers({
        maxPrice: 500,
        sort: "price_asc",
        brandIds: ["brand-burger-king"],
        hiddenBrandIds: ["brand-rostics"],
        metro,
      }),
    ).toEqual([]);

    expect(requests.length).toBeGreaterThan(1);
    const requestedIds = requests.flatMap((request) => {
      expect(request.href.length).toBeLessThan(8192);
      expect(request.searchParams.get("price")).toBe("lte.500");
      expect(request.searchParams.get("is_demo")).toBe("eq.false");
      expect(request.searchParams.getAll("brand_id")).toEqual([
        "in.(brand-burger-king)",
        'not.in.("brand-rostics")',
      ]);
      const filter = request.searchParams.get("id");
      expect(filter).toMatch(/^in\.\(/);
      return filter?.slice(4, -1).split(",") ?? [];
    });
    expect(requestedIds).toHaveLength(expectedIds.size);
    expect(new Set(requestedIds)).toEqual(new Set(expectedIds.keys()));
  } finally {
    clientSpy.mockRestore();
  }
});

it("widens the price window after grouping and completes portions above the cutoff", async () => {
  const [sample] = getMockOffers();
  if (!sample) throw new Error("Missing mock offer");
  const coffee = {
    ...sample,
    id: "coffee-a",
    title: "Кофе",
    price: 90,
    city: "Москва",
    conditions: "Комбо из меню ROSTIC’S по адресу Москва, улица Первая, 1.",
    is_demo: false,
    valid_from: null,
    valid_to: null,
  };
  const anotherCoffee = {
    ...coffee,
    id: "coffee-b",
    conditions: "Комбо из меню ROSTIC’S по адресу Москва, улица Вторая, 2.",
  };
  const combo = (quantity: number, price: number) => ({
    ...coffee,
    id: `strips-${quantity}`,
    brand: { ...sample.brand, id: "brand-vkusno-i-tochka" },
    price,
    title: `Стрипсы (${quantity} шт.) Комбо · стандартный`,
    composition: [`Стрипсы (${quantity} шт.)`, "Картофель", "Напиток"],
    conditions: "Комбо из меню по адресу Москва, улица Первая, 1.",
    restrictions: null,
    source_url: `https://vkusnoitochka.ru/menu/kombo-obed_2/stripsy-${quantity}-sht-kombo_2`,
  });
  const pie = { ...coffee, id: "pie", title: "Пирожок", price: 560 };
  const secondPie = { ...pie, id: "pie-b", conditions: anotherCoffee.conditions };
  const tea = { ...coffee, id: "tea", title: "Чай", price: 650 };
  const cookie = { ...coffee, id: "cookie", title: "Печенье", price: 650 };
  const expensiveCoffee = { ...anotherCoffee, price: 660, id: "coffee-c" };
  const rows = [
    coffee,
    anotherCoffee,
    combo(3, 285),
    pie,
    secondPie,
    cookie,
    tea,
    expensiveCoffee,
    combo(7, 760),
  ];
  const priceWindows: string[][] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.pathname.endsWith("/brands")) {
      const brands = [...new Map(rows.map(({ brand }) => [brand.id, brand])).values()];
      return new Response(JSON.stringify(brands));
    }
    const { searchParams } = url;
    expect(searchParams.get("is_demo")).toBe("eq.false");
    const bounds = searchParams.getAll("price");
    priceWindows.push(bounds);
    const upperBound = Number(bounds[0]?.split(".")[1]);
    const lowerBound = Number(bounds[1]?.split(".")[1]);
    const sources = searchParams.getAll("or").find((entry) => entry.includes("source_url"));
    const matches = rows.filter(
      ({ price, source_url }) =>
        price > lowerBound &&
        price <= upperBound &&
        (!sources ||
          sources.includes(JSON.stringify(source_url)) ||
          source_url.includes("stripsy-")),
    );
    const offers = matches.map(({ brand, ...offer }) => ({ ...offer, brand_id: brand.id }));
    return new Response(JSON.stringify(offers), {
      headers: { "content-range": `0-${offers.length - 1}/${offers.length}` },
    });
  });
  const client = createClient("https://example.com", "test-key", {
    global: { fetch },
    auth: { persistSession: false },
  });
  const clientSpy = vi.spyOn(supabaseClient, "getSupabaseClient").mockReturnValue(client);
  try {
    const params = {
      maxPrice: 900,
      pageSize: 2,
      menuPeriod: "regular" as const,
      filters: { query: "", categories: [], brands: [], hiddenBrands: [], soon: false },
    };
    const page = await supabaseApi.listCatalogPage(params);

    expect(priceWindows).toEqual([
      ["lte.275", "gt.-1"],
      ["lte.550", "gt.275"],
      ["lte.900", "gt.550"],
    ]);
    expect(page).toMatchObject({ priceCeiling: 550, shownCount: 2, hasMore: true });
    const cards = buildCatalogCards([...page.offers, ...page.additionalOffers], undefined, true);
    expect(cards.slice(0, page.shownCount)).toMatchObject([
      { offer: { id: "coffee-a", priceRange: { min: 90, max: 660 } }, addressCount: 2 },
      {
        offer: { id: "strips-3" },
        combo: { portions: [{ quantity: 3 }, { quantity: 7, offers: [{ price: 760 }] }] },
      },
    ]);

    const nextPage = await supabaseApi.listCatalogPage(params, page);
    expect(priceWindows.slice(3)).toEqual([["lte.650", "gt.550"]]);
    expect(nextPage).toMatchObject({ priceCeiling: 650, shownCount: 4, hasMore: true });
    expect(
      buildCatalogCards([...nextPage.offers, ...nextPage.additionalOffers], undefined, true)
        .slice(0, nextPage.shownCount)
        .map(({ offer, addressCount }) => [offer.id, addressCount]),
    ).toEqual([
      ["coffee-a", 2],
      ["strips-3", 1],
      ["pie", 2],
      ["cookie", 1],
    ]);

    const lastPage = await supabaseApi.listCatalogPage(params, nextPage);
    expect(priceWindows.slice(4)).toEqual([
      ["lte.750", "gt.650"],
      ["lte.900", "gt.750"],
    ]);
    expect(lastPage).toMatchObject({
      priceCeiling: 900,
      shownCount: 5,
      hasMore: false,
      additionalOffers: [],
    });
    expect(buildCatalogCards(lastPage.offers, undefined, true)).toEqual(
      buildCatalogCards(rows, undefined, true),
    );
  } finally {
    clientSpy.mockRestore();
  }
});

it("uses catalog rows already loaded and shares the full budget data across filters", async () => {
  const [sample] = getMockOffers();
  if (!sample) throw new Error("Missing mock offer");
  const prefix = { offers: [{ ...sample, price: 100 }], priceCeiling: 150 };
  const rest = [{ ...sample, id: "rest", price: 200 }];
  const read = vi.spyOn(api, "listCatalogBudgetOffers").mockResolvedValue(rest);
  const client = new QueryClient();
  try {
    const query = catalogBudgetOffersOptions(client, 500, prefix);
    const expected = [...prefix.offers, ...rest];
    expect(await client.fetchQuery(query)).toEqual(expected);
    expect(await client.fetchQuery(catalogBudgetOffersOptions(client, 500))).toEqual(expected);
    expect(read).toHaveBeenCalledExactlyOnceWith(500, 150, expect.any(AbortSignal));
  } finally {
    client.clear();
    read.mockRestore();
  }
});

it("limits public brands, counts, offer links, and favorites to real records", async () => {
  const reads: Array<[string, string | null]> = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const table = url.pathname.split("/").at(-1) ?? "";
    const filters: Record<string, string> = {
      brands: "offers.is_demo",
      offers: "is_demo",
      favorites: "offer.is_demo",
    };
    reads.push([table, url.searchParams.get(filters[table] ?? "")]);
    expect(
      url.searchParams.get(
        table === "brands"
          ? "offers.source_url"
          : table === "favorites"
            ? "offer.source_url"
            : "source_url",
      ),
    ).toBe("not.like.https://dodopizza.ru/*/product/2-sousa");
    return new Response("[]", { headers: { "content-range": "*/0" } });
  });
  const client = createClient("https://example.com", "test-key", {
    global: { fetch },
    auth: { persistSession: false },
  });
  const clientSpy = vi.spyOn(supabaseClient, "getSupabaseClient").mockReturnValue(client);
  const userSpy = vi
    .spyOn(supabaseClient, "getSupabaseUserId")
    .mockResolvedValue("catalog-test-user");
  try {
    expect(await supabaseApi.listCatalogBrands(1000)).toEqual([]);
    expect(await supabaseApi.listCatalogBudgetOffers(1000, 150)).toEqual([]);
    expect(await supabaseApi.findCheapestOfferPrice("regular")).toBeNull();
    expect(await supabaseApi.getOffer("a-demo-id")).toBeNull();
    expect(await supabaseApi.listFavorites()).toEqual([]);
    expect(reads).toEqual([
      ["brands", "eq.false"],
      ["offers", "eq.false"],
      ["offers", "eq.false"],
      ["offers", "eq.false"],
      ["favorites", "eq.false"],
    ]);
  } finally {
    userSpy.mockRestore();
    clientSpy.mockRestore();
  }
});

it("keeps a quick card visit in the same analytics funnel as a deferred real search", async () => {
  window.sessionStorage.clear();
  const writes: Array<{ name: string; params: Record<string, unknown> }> = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
    writes.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 201 });
  });
  const client = createClient("https://example.com", "test-key", {
    global: { fetch },
    auth: { persistSession: false },
  });
  const clientSpy = vi.spyOn(supabaseClient, "getSupabaseClient").mockReturnValue(client);
  const userSpy = vi
    .spyOn(supabaseClient, "getSupabaseUserId")
    .mockResolvedValue("catalog-test-user");
  let resolveCounts!: (counts: EventParams["search_completed"]) => void;
  const counts = new Promise<EventParams["search_completed"]>((resolve) => {
    resolveCounts = resolve;
  });
  const searchEvent = {
    search_id: "search",
    budget: 1000,
    sort: "price_asc",
    budget_results_count: 6851,
    results_count: 120,
    active_filter_count: 1,
    active_filters: [{ type: "brand", value: "rostics" }],
    query_present: false,
    data_mode: "real",
  } satisfies EventParams["search_completed"];
  const visitEvent = {
    offer_id: "offer",
    brand_id: "brand-rostics",
    price: 100,
    source: "catalog",
    search_id: "search",
    data_mode: "real",
  } satisfies EventParams["offer_viewed"];
  try {
    await supabaseApi.trackEvent("catalog_opened", { page: "catalog", data_mode: "real" });
    const search = supabaseApi.trackEvent("search_completed", counts);
    const view = supabaseApi.trackEvent("offer_viewed", visitEvent);
    await Promise.resolve();
    expect(writes.map(({ name }) => name)).toEqual(["catalog_opened"]);
    resolveCounts(searchEvent);
    await Promise.all([search, view]);
    expect(writes.map(({ name }) => name)).toEqual([
      "catalog_opened",
      "search_completed",
      "offer_viewed",
    ]);
    expect(writes[1]?.params).toMatchObject({
      ...searchEvent,
      client_occurred_at: expect.any(String),
    });
    expect(writes.map(({ params }) => params["data_mode"])).toEqual(["real", "real", "real"]);

    const unavailable = supabaseApi.trackEvent(
      "search_completed",
      Promise.reject(new Error("timeout")),
    );
    await Promise.all([unavailable, supabaseApi.trackEvent("offer_viewed", visitEvent)]);
    expect(writes.map(({ name }) => name)).toEqual([
      "catalog_opened",
      "search_completed",
      "offer_viewed",
      "offer_viewed",
    ]);
  } finally {
    resolveCounts(searchEvent);
    window.sessionStorage.clear();
    userSpy.mockRestore();
    clientSpy.mockRestore();
  }
});
