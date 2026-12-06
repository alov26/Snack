import { describe, expect, it } from "vitest";

import { metroCatalog } from "@/lib/api/metroCatalog";
import { findMetroStation, getStationOfferDistances, nearestOfferDistance } from "@/lib/metro";
import { parseCatalogSearch, parseOfferSearch } from "@/lib/search";

describe("metro catalog", () => {
  it("keeps station IDs in links and distinguishes stations with the same name", () => {
    expect(metroCatalog.stations).toHaveLength(309);
    for (const { id } of metroCatalog.stations) {
      const metro = `m-${id}`;
      expect(parseCatalogSearch({ metro }).metro).toBe(metro);
      expect(parseOfferSearch({ metro, from: "catalog" }).metro).toBe(metro);
    }

    expect(findMetroStation(metroCatalog, "m-6.126")?.line).toBe("Калужско-Рижская");
    expect(findMetroStation(metroCatalog, "m-97.822")?.line).toBe("Большая кольцевая линия");
    expect(parseCatalogSearch({ metro: "6.126" }).metro).toBeUndefined();
    expect(parseCatalogSearch({ metro: "m-5.104", metroWide: "1" }).metroWide).toBe(1);
    expect(parseOfferSearch({ metro: "m-5.104", metroWide: 1 }).metroWide).toBe(1);
    expect(parseCatalogSearch({ metroWide: 1 }).metroWide).toBeUndefined();
  });

  it("uses all attached stations and skips unlinked stations within the former two-kilometre radius", () => {
    const mira = "rostics-mira-92s1-app-1058934";
    const komsomolsky = "vit-64-menu-stripsy-7-sht-kombo_1-2123de7cfc";

    expect(getStationOfferDistances(metroCatalog, "6.126").get(mira)).toBeCloseTo(52.22, 2);
    expect(getStationOfferDistances(metroCatalog, "97.822").get(mira)).toBeCloseTo(141.55, 2);
    expect(getStationOfferDistances(metroCatalog, "5.104").has(komsomolsky)).toBe(false);
    expect(getStationOfferDistances(metroCatalog, "1.152").get(komsomolsky)).toBeCloseTo(18.82, 2);
  });

  it("retains the nearest-station fallback even beyond two kilometres", () => {
    const coupon = "rostics-74021676-coupon-1058934";
    const assigned = metroCatalog.stations.filter((station) =>
      getStationOfferDistances(metroCatalog, station.id).has(coupon),
    );
    expect(assigned.map(({ id }) => id)).toEqual(["8.88"]);
    expect(getStationOfferDistances(metroCatalog, "8.88").get(coupon)).toBeCloseTo(2208.83, 2);
  });

  it("adds restaurants within two kilometres when expanded and keeps the map links", () => {
    const komsomolsky = "vit-64-menu-stripsy-7-sht-kombo_1-2123de7cfc";
    const crimean = "vit-1091-menu-stripsy-7-sht-kombo_1-2123de7cfc";
    const fallback = "rostics-74021676-coupon-1058934";
    const assigned = getStationOfferDistances(metroCatalog, "5.104");
    const expanded = getStationOfferDistances(metroCatalog, "5.104", true);

    expect(expanded.get(komsomolsky)).toBeCloseTo(1165.57, 2);
    expect(expanded.get(crimean)).toBeCloseTo(577.47, 2);
    expect(assigned.has(komsomolsky)).toBe(false);
    expect(getStationOfferDistances(metroCatalog, "8.88", true).get(fallback)).toBeCloseTo(
      2208.83,
      2,
    );
  });

  it("shows the closest distance among addresses in a card", () => {
    const nearby = new Map([
      ["inside", 515],
      ["at-station", 0],
    ]);
    expect(nearestOfferDistance(["inside", "at-station"], nearby)).toBe(0);
    expect(nearestOfferDistance(["outside"], nearby)).toBeUndefined();
  });
});
