import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { queryKeys } from "./queryKeys";

export function useOffer(id: string) {
  return useQuery({
    queryKey: queryKeys.offer(id),
    queryFn: () => api.getOffer(id),
  });
}
