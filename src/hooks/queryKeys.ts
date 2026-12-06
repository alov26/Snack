import type { CatalogScope } from "@/lib/api";
import type { VkusnoMenuPeriod } from "@/lib/vkusnoMenu";

export const queryKeys = {
  offers: (maxPrice: number, { brandIds, hiddenBrandIds, metro }: CatalogScope = {}) =>
    ["offers", maxPrice, brandIds ?? [], hiddenBrandIds ?? [], metro ?? null] as const,
  catalogBrands: (maxPrice: number) => ["catalog-brands", maxPrice] as const,
  catalogBudgetStats: (maxPrice: number, menuPeriod: VkusnoMenuPeriod) =>
    ["catalog-budget-stats", maxPrice, menuPeriod] as const,
  cheapestOfferPrice: (menuPeriod: VkusnoMenuPeriod) =>
    ["cheapest-offer-price", menuPeriod] as const,
  offer: (id: string, metro?: string, metroWide?: boolean, menuPeriod?: VkusnoMenuPeriod) =>
    ["offer", id, metro, metroWide, menuPeriod] as const,
  metroCatalog: ["metro-catalog"] as const,
  favorites: ["favorites"] as const,
};
