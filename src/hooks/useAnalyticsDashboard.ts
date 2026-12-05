import { useQuery } from "@tanstack/react-query";
import { api, type AnalyticsOptions } from "@/lib/api";

export function useAnalyticsDashboard(userId: string | undefined, options: AnalyticsOptions) {
  return useQuery({
    queryKey: ["analytics-dashboard", userId, options],
    queryFn: () => api.getAnalyticsDashboard(options),
    enabled: Boolean(userId),
    retry: false,
  });
}
