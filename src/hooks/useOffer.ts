import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";
import { queryKeys } from "./queryKeys";

export function useOffer(
  id: string,
  metro?: string,
  metroWide?: boolean,
  menuPeriod?: VkusnoMenuPeriod,
) {
  return useQuery({
    queryKey: queryKeys.offer(id, metro, metroWide, menuPeriod),
    queryFn: () => api.getOffer(id, metro, metroWide, menuPeriod),
  });
}
