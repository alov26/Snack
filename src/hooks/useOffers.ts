import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api, type SortOrder } from "@/lib/api";
import { queryKeys } from "./queryKeys";

export function useOffers(params: { maxPrice: number; sort: SortOrder }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.offers(params.maxPrice, params.sort),
    queryFn: () => api.listOffers(params),
    enabled,
    // Пока грузится новая подборка, на экране остаётся предыдущая.
    placeholderData: keepPreviousData,
  });
}
