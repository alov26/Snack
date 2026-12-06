import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";

import { api, type Offer, type SortOrder } from "@/lib/api";
import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";
import { queryKeys } from "./queryKeys";

const CATALOG_STALE_TIME_MS = 60_000;

export function useOffers(params: { maxPrice: number; sort: SortOrder }, enabled = true) {
  const { maxPrice, sort } = params;
  const select = useCallback(
    (offers: Offer[]) =>
      sort === "price_asc" ? offers : [...offers].sort((a, b) => b.price - a.price),
    [sort],
  );
  return useQuery({
    queryKey: queryKeys.offers(maxPrice),
    queryFn: ({ signal }) => api.listOffers({ maxPrice, sort: "price_asc" }, signal),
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
