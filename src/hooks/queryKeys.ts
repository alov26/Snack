import type { SortOrder } from "@/lib/api";
import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";

export const queryKeys = {
  offers: (maxPrice: number, sort: SortOrder) => ["offers", maxPrice, sort] as const,
  offer: (id: string, metro?: string, metroWide?: boolean, menuPeriod?: VkusnoMenuPeriod) =>
    ["offer", id, metro, metroWide, menuPeriod] as const,
  metroCatalog: ["metro-catalog"] as const,
  favorites: ["favorites"] as const,
};
