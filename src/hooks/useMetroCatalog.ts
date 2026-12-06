import { skipToken, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { queryKeys } from "./queryKeys";

export function useMetroCatalog() {
  return useQuery({
    queryKey: queryKeys.metroCatalog,
    queryFn: api.getMetroCatalog ?? skipToken,
    staleTime: Infinity,
  });
}
