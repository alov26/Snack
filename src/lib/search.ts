import { MAX_BUDGET, MIN_BUDGET } from "./config";
import type { SortOrder } from "./api";

export const DEFAULT_SORT: SortOrder = "price_asc";

export type OfferSource = "catalog" | "favorites";

export interface CatalogSearch {
  budget?: number | undefined;
  sort?: SortOrder | undefined;
  simulate?: string | undefined;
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

export function parseSimulateSearch(search: Record<string, unknown>): SimulateSearch {
  return { simulate: parseSimulate(search["simulate"]) };
}

export function parseCatalogSearch(search: Record<string, unknown>): CatalogSearch {
  return {
    budget: parseBudget(search["budget"]),
    sort: parseSort(search["sort"]),
    simulate: parseSimulate(search["simulate"]),
  };
}

export function parseOfferSearch(search: Record<string, unknown>): OfferSearch {
  const from = search["from"];
  return {
    ...parseCatalogSearch(search),
    from: from === "catalog" || from === "favorites" ? from : undefined,
  };
}
