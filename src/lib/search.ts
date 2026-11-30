import { MAX_BUDGET, MIN_BUDGET } from "./config";
import type { SortOrder } from "./api";
import { CATEGORIES, joinList, splitList } from "./filters";

export const DEFAULT_SORT: SortOrder = "price_asc";

export type OfferSource = "catalog" | "favorites";

export interface CatalogSearch {
  budget?: number | undefined;
  sort?: SortOrder | undefined;
  simulate?: string | undefined;
  /** Поиск по названию и составу. */
  q?: string | undefined;
  /** Типы еды через запятую: «burgers,pizza». */
  cat?: string | undefined;
  /** Выбранные сети через запятую: «a,b». */
  brand?: string | undefined;
  /** Скрытые сети через запятую. */
  hide?: string | undefined;
  /** 1 — только акции, которые скоро закончатся. */
  soon?: 1 | undefined;
}

export interface OfferSearch extends CatalogSearch {
  from?: OfferSource | undefined;
}

export interface SimulateSearch {
  simulate?: string | undefined;
}

function parseBudget(raw: unknown): number | undefined {
  const amount = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  return Number.isInteger(amount) && amount >= MIN_BUDGET && amount <= MAX_BUDGET
    ? amount
    : undefined;
}

function parseSort(raw: unknown): SortOrder | undefined {
  return raw === "price_asc" || raw === "price_desc" ? raw : undefined;
}

function parseSimulate(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.length > 0 ? raw : undefined;
}

export const MAX_QUERY_LENGTH = 60;

function parseQuery(raw: unknown): string | undefined {
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  const text = String(raw).trim().slice(0, MAX_QUERY_LENGTH);
  return text.length > 0 ? text : undefined;
}

/** Список через запятую; значения, не прошедшие проверку, отбрасываются. */
function parseList(raw: unknown, isValid: (item: string) => boolean): string | undefined {
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  return joinList(splitList(String(raw)).filter(isValid));
}

const isCategory = (item: string) => (CATEGORIES as readonly string[]).includes(item);
const isBrandSlug = (item: string) => /^[a-z0-9_-]{1,40}$/i.test(item);

function parseSoon(raw: unknown): 1 | undefined {
  return raw === 1 || raw === "1" || raw === true ? 1 : undefined;
}

export function parseSimulateSearch(search: Record<string, unknown>): SimulateSearch {
  return { simulate: parseSimulate(search["simulate"]) };
}

export function parseCatalogSearch(search: Record<string, unknown>): CatalogSearch {
  return {
    budget: parseBudget(search["budget"]),
    sort: parseSort(search["sort"]),
    simulate: parseSimulate(search["simulate"]),
    q: parseQuery(search["q"]),
    cat: parseList(search["cat"], isCategory),
    brand: parseList(search["brand"], isBrandSlug),
    hide: parseList(search["hide"], isBrandSlug),
    soon: parseSoon(search["soon"]),
  };
}

export function parseOfferSearch(search: Record<string, unknown>): OfferSearch {
  const from = search["from"];
  return {
    budget: parseBudget(search["budget"]),
    sort: parseSort(search["sort"]),
    simulate: parseSimulate(search["simulate"]),
    from: from === "catalog" || from === "favorites" ? from : undefined,
  };
}
