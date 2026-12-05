import { beforeEach, describe, expect, it } from "vitest";

import { mockApi } from "@/lib/api/mockApi";
import { getMockOffers } from "@/lib/api/mockData";
import { isExpired } from "@/lib/format";

describe("mockApi", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("has 12 demo offers priced 99–650 ₽ from made-up chains", () => {
    const offers = getMockOffers();
    expect(offers).toHaveLength(12);
    expect(offers.every((offer) => offer.is_demo)).toBe(true);
    expect(Math.min(...offers.map((offer) => offer.price))).toBe(99);
    expect(Math.max(...offers.map((offer) => offer.price))).toBe(650);
    expect(new Set(offers.map((offer) => offer.brand.name))).toEqual(
      new Set(["Сеть А", "Сеть Б", "Сеть В", "Сеть Г"]),
    );
  });

  it("returns 5–7 active offers for 300 ₽, sorted, and nothing for 50 ₽", async () => {
    const cheap = await mockApi.listOffers({ maxPrice: 300, sort: "price_asc" });
    expect(cheap.length).toBeGreaterThanOrEqual(5);
    expect(cheap.length).toBeLessThanOrEqual(7);
    expect(cheap.every((offer) => offer.price <= 300 && !isExpired(offer.valid_to))).toBe(true);
    const prices = cheap.map((offer) => offer.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    expect(await mockApi.listOffers({ maxPrice: 50, sort: "price_asc" })).toEqual([]);
  });

  it("hides the expired offer from the list but keeps it for the card and favorites", async () => {
    const expired = getMockOffers().find((offer) => isExpired(offer.valid_to));
    expect(expired).toBeDefined();
    if (!expired) return;

    const all = await mockApi.listOffers({ maxPrice: 10000, sort: "price_desc" });
    expect(all).toHaveLength(11);
    expect(all.some((offer) => offer.id === expired.id)).toBe(false);
    expect((await mockApi.getOffer(expired.id))?.id).toBe(expired.id);
    expect(await mockApi.getOffer("missing")).toBeNull();
  });

  it("saves a favorite once, however many times it is added, and removes it", async () => {
    await mockApi.addFavorite("offer-1");
    await mockApi.addFavorite("offer-1");
    await mockApi.addFavorite("offer-2");
    const saved = await mockApi.listFavorites();
    expect(saved.map((item) => item.offer.id).sort()).toEqual(["offer-1", "offer-2"]);

    await mockApi.removeFavorite("offer-1");
    expect((await mockApi.listFavorites()).map((item) => item.offer.id)).toEqual(["offer-2"]);
  }, 15_000);

  it("records events with test markers and never throws", async () => {
    await expect(mockApi.trackEvent("catalog_opened", { page: "catalog" })).resolves.toBeUndefined();
    const raw = window.localStorage.getItem("perekus.events");
    const events: unknown = JSON.parse(raw ?? "[]");
    expect(events).toMatchObject([
      {
        name: "catalog_opened",
        is_test: true,
        params: { page: "catalog", data_mode: "demo" },
      },
    ]);
    expect(window.localStorage.getItem("perekus.anon_id")).toBeTruthy();
    expect(window.sessionStorage.getItem("perekus.session_id")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("keeps user identity separate from a tab session and reuses the same session in that tab", async () => {
    await mockApi.trackEvent("catalog_opened", { page: "catalog" });
    await mockApi.trackEvent("catalog_opened", { page: "catalog" });

    const raw = window.localStorage.getItem("perekus.events");
    const events = JSON.parse(raw ?? "[]") as Array<{
      user_id: string;
      session_id: string;
      id: string;
    }>;
    expect(events).toHaveLength(2);
    expect(events[0]?.user_id).toBe(events[1]?.user_id);
    expect(events[0]?.session_id).toBe(events[1]?.session_id);
    expect(events[0]?.session_id).not.toBe(events[0]?.user_id);
    expect(events[0]?.id).not.toBe(events[1]?.id);
  });
});
