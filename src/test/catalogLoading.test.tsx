import { createClient } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { useOffers } from "@/hooks/useOffers";
import { api, type SortOrder } from "@/lib/api";
import { getMockOffers } from "@/lib/api/mockData";
import { readCatalogPages, supabaseApi } from "@/lib/api/supabaseApi";
import * as supabaseClient from "@/lib/api/supabaseClient";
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
