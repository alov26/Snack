import { describe, expect, it } from "vitest";

import type { Offer } from "@/lib/api";
import { getMockOffers } from "@/lib/api/mockData";
import { ENDING_SOON_DAYS } from "@/lib/config";
import {
  countActiveFilters,
  filterOffers,
  splitList,
  toggleBrandFilter,
  type OfferFilters,
} from "@/lib/filters";
import { daysLeft } from "@/lib/format";
import { parseCatalogSearch } from "@/lib/search";

const none: OfferFilters = { query: "", categories: [], brands: [], hiddenBrands: [], soon: false };
const titles = (offers: Offer[]) => offers.map((offer) => offer.title);
const run = (filters: Partial<OfferFilters>) =>
  filterOffers(getMockOffers(), { ...none, ...filters });

describe("filterOffers", () => {
  it("keeps every offer when no filter is set", () => {
    expect(run({})).toHaveLength(12);
  });

  it("finds a dish by a substring of the title or the composition, ignoring case", () => {
    expect(titles(run({ query: "ЧИЗБУРГЕР" }))).toEqual(["Бургер-сет «Пара»"]);
    expect(titles(run({ query: "перемен" }))).toEqual(["Комбо «Перемена»"]);
  });

  it("shows offers that have at least one of the chosen food types", () => {
    const found = run({ categories: ["pizza", "rolls"] });
    expect(titles(found)).toEqual([
      "Ролл и напиток",
      "Кусок пиццы и чай",
      "Студенческий обед",
      "Роллы на компанию",
      "Пицца целиком",
    ]);
  });

  it("shows only the chosen chains, and hiding a chain wins over choosing it", () => {
    expect(new Set(run({ brands: ["a", "b"] }).map((offer) => offer.brand.name))).toEqual(
      new Set(["Сеть А", "Сеть Б"]),
    );
    expect(
      new Set(run({ brands: ["a", "b"], hiddenBrands: ["a"] }).map((offer) => offer.brand.name)),
    ).toEqual(new Set(["Сеть Б"]));
    expect(run({ hiddenBrands: ["c"] }).some((offer) => offer.brand.name === "Сеть В")).toBe(false);
  });

  it("keeps only active offers ending within ENDING_SOON_DAYS days", () => {
    const found = run({ soon: true });
    expect(titles(found)).toEqual(["Кусок пиццы и чай"]);
    expect(
      found.every((offer) => {
        const left = daysLeft(offer.valid_to);
        return left !== null && left >= 0 && left <= ENDING_SOON_DAYS;
      }),
    ).toBe(true);
  });

  it("combines the groups with AND", () => {
    expect(titles(run({ categories: ["burgers"], brands: ["d"], query: "фри" }))).toEqual([
      "Бургер-сет «Пара»",
      "Двойной сет",
      "Сет «Вся группа»",
    ]);
    expect(run({ categories: ["pizza"], brands: ["a"] })).toEqual([]);
  });
});

describe("countActiveFilters", () => {
  it("counts the search, each food type, each chosen and hidden chain and the toggle", () => {
    expect(countActiveFilters(none)).toBe(0);
    expect(
      countActiveFilters({
        query: "чиз",
        categories: ["burgers", "pizza"],
        brands: ["a"],
        hiddenBrands: ["c"],
        soon: true,
      }),
    ).toBe(6);
  });
});

describe("toggleBrandFilter", () => {
  it("moves a chain between selected and hidden while preserving the other chains", () => {
    const selected = { brands: ["a", "b"], hiddenBrands: ["c"] };
    const hidden = toggleBrandFilter(selected, "hiddenBrands", "a");
    expect(hidden).toEqual({ brands: ["b"], hiddenBrands: ["c", "a"] });
    expect(toggleBrandFilter(hidden, "brands", "a")).toEqual({
      brands: ["b", "a"],
      hiddenBrands: ["c"],
    });
    expect(toggleBrandFilter(hidden, "hiddenBrands", "a")).toEqual({
      brands: ["b"],
      hiddenBrands: ["c"],
    });
  });
});

describe("parseCatalogSearch", () => {
  it("restores filters from the address", () => {
    expect(
      parseCatalogSearch({
        q: "чизбургер",
        cat: "burgers,pizza",
        brand: "a,b",
        hide: "c",
        soon: 1,
      }),
    ).toMatchObject({ q: "чизбургер", cat: "burgers,pizza", brand: "a,b", hide: "c", soon: 1 });
  });

  it("ignores invalid values", () => {
    expect(
      parseCatalogSearch({ q: "  ", cat: "soup,pizza,pizza", brand: "<b>", hide: {}, soon: "yes" }),
    ).toMatchObject({
      q: undefined,
      cat: "pizza",
      brand: undefined,
      hide: undefined,
      soon: undefined,
    });
  });
  it("keeps the internal category out of public search filters", () => {
    expect(parseCatalogSearch({ cat: "other" }).cat).toBeUndefined();
    expect(parseCatalogSearch({ cat: "other,combo" }).cat).toBe("combo");
    const [sample] = getMockOffers();
    if (!sample) throw new Error("Missing mock offer");
    const general = { ...sample, categories: ["other" as const] };
    expect(filterOffers([general], none)).toEqual([general]);
    expect(filterOffers([general], { ...none, categories: ["combo"] })).toEqual([]);
  });
  it("can still show other chains when an old link selects and hides the same chain", () => {
    const { brand, hide } = parseCatalogSearch({ brand: "a", hide: "a" });
    expect(brand).toBeUndefined();
    const found = run({ brands: splitList(brand), hiddenBrands: splitList(hide) });
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((offer) => offer.brand.name !== "Сеть А")).toBe(true);
  });
});

describe("mock offers", () => {
  it("carry the food types and emoji from the brief", () => {
    const byTitle = new Map(getMockOffers().map((offer) => [offer.title, offer]));
    expect(byTitle.get("Комбо «Перемена»")).toMatchObject({
      categories: ["burgers", "combo"],
      emoji: "🍔🍵",
    });
    expect(byTitle.get("Ролл и напиток")).toMatchObject({ categories: ["rolls"], emoji: "🌯🥤" });
    expect(byTitle.get("Кусок пиццы и чай")).toMatchObject({
      categories: ["pizza"],
      emoji: "🍕🍵",
    });
    expect(byTitle.get("Студенческий обед")).toMatchObject({
      categories: ["rolls", "combo"],
      emoji: "🌯🥤",
    });
  });
});
