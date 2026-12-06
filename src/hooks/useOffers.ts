import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";

import {
  api,
  type CatalogOffersQuery,
  type CatalogPage,
  type CatalogPageQuery,
  type Offer,
} from "@/lib/api";
import { todayIso } from "@/lib/format";
import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";
import { queryKeys } from "./queryKeys";

const CATALOG_STALE_TIME_MS = 60_000;
const BUDGET_OFFERS_TIMEOUT_MS = 45_000;

export function useOffers(params: CatalogOffersQuery, enabled = true) {
  const { maxPrice, sort, ...scope } = params;
  const select = useCallback(
    (offers: Offer[]) =>
      sort === "price_asc" ? offers : [...offers].sort((a, b) => b.price - a.price),
    [sort],
  );
  return useQuery({
    queryKey: queryKeys.offers(maxPrice, scope),
    queryFn: ({ signal }) => api.listOffers({ maxPrice, sort: "price_asc", ...scope }, signal),
    select,
    enabled,
    staleTime: CATALOG_STALE_TIME_MS,
    // Пока грузится новая подборка, на экране остаётся предыдущая.
    placeholderData: keepPreviousData,
  });
}

export function useCatalogPages(
  params: CatalogPageQuery,
  searchId: string | undefined,
  enabled: boolean,
) {
  const { listCatalogPage } = api;
  return useInfiniteQuery({
    queryKey: ["catalog-pages", searchId, params],
    queryFn: listCatalogPage
      ? ({ pageParam, signal }) => listCatalogPage(params, pageParam, signal)
      : skipToken,
    initialPageParam: undefined as CatalogPage | undefined,
    getNextPageParam: (page) => (page.hasMore ? page : undefined),
    // Each page contains the rows from earlier price ranges. Retain only the latest result.
    maxPages: 1,
    enabled: enabled && Boolean(searchId),
    staleTime: CATALOG_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function useCheapestOfferPrice(menuPeriod: VkusnoMenuPeriod, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.cheapestOfferPrice(menuPeriod),
    queryFn: ({ signal }) => api.findCheapestOfferPrice(menuPeriod, signal),
    enabled,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function useCatalogBrands(maxPrice: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.catalogBrands(maxPrice),
    queryFn: ({ signal }) => api.listCatalogBrands(maxPrice, signal),
    enabled,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function catalogBudgetOffersOptions(
  client: QueryClient,
  maxPrice: number,
  prefix?: Pick<CatalogPage, "offers" | "priceCeiling">,
) {
  return queryOptions({
    queryKey: queryKeys.catalogBudgetOffers(maxPrice, todayIso()),
    queryFn: async () => {
      const cached = client.getQueryState<Offer[]>(queryKeys.offers(maxPrice));
      if (cached?.data && Date.now() - cached.dataUpdatedAt < CATALOG_STALE_TIME_MS) {
        return cached.data;
      }

      // Keep counting after navigation to an offer, with a deadline for the event queue.
      const request = new AbortController();
      const timeout = setTimeout(() => request.abort(), BUDGET_OFFERS_TIMEOUT_MS);
      try {
        const remaining = await api.listCatalogBudgetOffers(
          maxPrice,
          prefix?.priceCeiling,
          request.signal,
        );
        return prefix ? [...prefix.offers, ...remaining] : remaining;
      } finally {
        clearTimeout(timeout);
      }
    },
    staleTime: CATALOG_STALE_TIME_MS,
  });
}
