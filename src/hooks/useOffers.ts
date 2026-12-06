import { keepPreviousData, queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { api, type CatalogOffersQuery, type Offer } from "@/lib/api";
import { getCatalogBudgetStats } from "@/lib/catalog";
import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";
import { queryKeys } from "./queryKeys";

const CATALOG_STALE_TIME_MS = 60_000;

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

export function catalogBudgetStatsOptions(
  client: QueryClient,
  maxPrice: number,
  menuPeriod: VkusnoMenuPeriod,
) {
  return queryOptions({
    queryKey: queryKeys.catalogBudgetStats(maxPrice, menuPeriod),
    queryFn: () => {
      const cached = client.getQueryState<Offer[]>(queryKeys.offers(maxPrice));
      if (cached?.data && Date.now() - cached.dataUpdatedAt < CATALOG_STALE_TIME_MS) {
        return getCatalogBudgetStats(cached.data, menuPeriod);
      }
      // A completed search can still need its analytics count after opening a card.
      return api.getCatalogBudgetStats(maxPrice, menuPeriod);
    },
    staleTime: CATALOG_STALE_TIME_MS,
  });
}
