import type { SortOrder } from "@/lib/api";

export const queryKeys = {
  offers: (maxPrice: number, sort: SortOrder) => ["offers", maxPrice, sort] as const,
  offer: (id: string) => ["offer", id] as const,
  favorites: ["favorites"] as const,
};
