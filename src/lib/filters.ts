import type { Brand, Category, Offer } from "./api";
import { ENDING_SOON_DAYS } from "./config";
import { daysLeft } from "./format";

export const CATEGORIES: readonly Exclude<Category, "other">[] = [
  "burgers",
  "rolls",
  "pizza",
  "chicken",
  "drinks",
  "combo",
];

export interface OfferFilters {
  /** Подстрока для поиска по названию и составу. */
  query: string;
  categories: readonly string[];
  /** Короткие имена сетей, см. brandSlug. */
  brands: readonly string[];
  hiddenBrands: readonly string[];
  soon: boolean;
  metro?: { id: string; distances: ReadonlyMap<string, number> } | undefined;
}

/** «a,b , a» -> ["a", "b"] */
export function splitList(raw: string | undefined): string[] {
  if (!raw) return [];
  const items = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return [...new Set(items)];
}

/** Пустой список в адрес не попадает. */
export function joinList(items: readonly string[]): string | undefined {
  return items.length > 0 ? items.join(",") : undefined;
}

export function toggleItem(items: readonly string[], item: string): string[] {
  return items.includes(item) ? items.filter((other) => other !== item) : [...items, item];
}

type BrandFilters = Pick<OfferFilters, "brands" | "hiddenBrands">;

export function toggleBrandFilter(
  { brands, hiddenBrands }: BrandFilters,
  key: keyof BrandFilters,
  slug: string,
): BrandFilters {
  return {
    brands: key === "brands" ? toggleItem(brands, slug) : brands.filter((other) => other !== slug),
    hiddenBrands:
      key === "hiddenBrands"
        ? toggleItem(hiddenBrands, slug)
        : hiddenBrands.filter((other) => other !== slug),
  };
}

/** Имя сети для адреса страницы: «brand-a» -> «a». */
export function brandSlug(brand: Brand): string {
  return brand.id.replace(/^brand-/, "");
}

/** Сети из выдачи без повторов, по алфавиту. */
export function listBrands(offers: readonly Offer[]): Brand[] {
  const byId = new Map<string, Brand>();
  for (const offer of offers) byId.set(offer.brand.id, offer.brand);
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replaceAll("ё", "е");
}

/** Между группами «И», внутри группы «ИЛИ»; скрытая сеть главнее выбранной. */
export function filterOffers(
  offers: readonly Offer[],
  filters: OfferFilters,
  now: Date = new Date(),
): Offer[] {
  const query = normalize(filters.query);
  return offers.filter((offer) => {
    if (filters.metro && !filters.metro.distances.has(offer.id)) return false;
    const slug = brandSlug(offer.brand);
    if (filters.hiddenBrands.includes(slug)) return false;
    if (filters.brands.length > 0 && !filters.brands.includes(slug)) return false;
    if (
      filters.categories.length > 0 &&
      !offer.categories.some((category) => filters.categories.includes(category))
    ) {
      return false;
    }
    if (filters.soon) {
      const left = daysLeft(offer.valid_to, now);
      if (left === null || left < 0 || left > ENDING_SOON_DAYS) return false;
    }
    if (query.length > 0) {
      const haystack = normalize([offer.title, ...offer.composition].join(" "));
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/** Сколько фильтров включено: поиск, каждый тип еды, каждая выбранная и скрытая сеть, срок. */
export function countActiveFilters(filters: OfferFilters): number {
  return (
    (filters.query.trim().length > 0 ? 1 : 0) +
    filters.categories.length +
    filters.brands.length +
    filters.hiddenBrands.length +
    (filters.soon ? 1 : 0) +
    Number(Boolean(filters.metro))
  );
}
