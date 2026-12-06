import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";

export const queryKeys = {
  offers: (maxPrice: number) => ["offers", maxPrice] as const,
  cheapestOfferPrice: (menuPeriod: VkusnoMenuPeriod) =>
    ["cheapest-offer-price", menuPeriod] as const,
  offer: (id: string, metro?: string, metroWide?: boolean, menuPeriod?: VkusnoMenuPeriod) =>
    ["offer", id, metro, metroWide, menuPeriod] as const,
  metroCatalog: ["metro-catalog"] as const,
  favorites: ["favorites"] as const,
};
