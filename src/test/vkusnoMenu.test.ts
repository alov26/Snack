import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { useVkusnoMenuPeriod } from "@/hooks/useVkusnoMenuPeriod";
import type { Offer } from "@/lib/api";
import { getMockOffers } from "@/lib/api/mockData";
import { getVkusnoMenuClock, isOfferInVkusnoMenu, VKUSNO_BRAND_ID } from "@/lib/vkusnoMenu";

it("changes at 10:00 Moscow time and returns to breakfast at Moscow midnight", () => {
  expect(getVkusnoMenuClock(new Date("2026-12-06T06:59:59.750Z"))).toEqual({
    period: "breakfast",
    millisecondsToSwitch: 250,
  });
  expect(getVkusnoMenuClock(new Date("2026-12-06T07:00:00.000Z"))).toEqual({
    period: "regular",
    millisecondsToSwitch: 14 * 60 * 60 * 1000,
  });
  expect(getVkusnoMenuClock(new Date("2026-12-06T21:00:00.000Z"))).toEqual({
    period: "breakfast",
    millisecondsToSwitch: 10 * 60 * 60 * 1000,
  });
});

it("updates an already mounted catalog at the boundary and on focus", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-06T06:59:59.750Z"));
  const { result, unmount } = renderHook(() => useVkusnoMenuPeriod());
  try {
    expect(result.current).toBe("breakfast");
    act(() => vi.advanceTimersByTime(249));
    expect(result.current).toBe("breakfast");
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe("regular");

    vi.setSystemTime(new Date("2026-12-06T22:00:00.000Z"));
    act(() => window.dispatchEvent(new Event("focus")));
    expect(result.current).toBe("breakfast");
  } finally {
    unmount();
    vi.useRealTimers();
  }
});

it("keeps shared menu items and other networks while switching exclusive offers", () => {
  const [mock] = getMockOffers();
  if (!mock) throw new Error("Missing mock offer");
  const vkusno: Offer = { ...mock, brand: { ...mock.brand, id: VKUSNO_BRAND_ID }, is_demo: false };
  const offers: Offer[] = [
    { ...vkusno, id: "breakfast", restrictions: "Завтрак до 10:00. Цена относится к варианту." },
    { ...vkusno, id: "regular", restrictions: null },
    {
      ...vkusno,
      id: "vit-1091-menu-kombo-s-chiabattoy-s-tuntsom-2cacde002d",
      restrictions: "Цена относится к указанному варианту.",
    },
    {
      ...vkusno,
      id: "legacy-breakfast",
      restrictions: "Публикуется для меню завтрака (07:00—10:00).",
    },
    {
      ...vkusno,
      id: "legacy-regular",
      restrictions: "Публикуется для меню ночного меню, основного меню (10:00—00:00).",
    },
    {
      ...vkusno,
      id: "legacy-both",
      restrictions: "Публикуется для меню завтрака (05:00—10:00), основного меню (10:00—00:00).",
    },
    { ...vkusno, id: "vit-calendar-2026-12-06-main", restrictions: null },
    {
      ...vkusno,
      id: "vit-calendar-2026-12-06-breakfast",
      restrictions: "Только в этот день с 07:00 до 10:00, во время работы точки.",
    },
    {
      ...vkusno,
      id: "other-brand",
      brand: { ...mock.brand, id: "brand-other" },
      restrictions: "Завтрак до 10:00.",
    },
  ];
  expect(
    offers.filter((offer) => isOfferInVkusnoMenu(offer, "breakfast")).map(({ id }) => id),
  ).toEqual([
    "breakfast",
    "vit-1091-menu-kombo-s-chiabattoy-s-tuntsom-2cacde002d",
    "legacy-breakfast",
    "legacy-both",
    "vit-calendar-2026-12-06-breakfast",
    "other-brand",
  ]);
  expect(
    offers.filter((offer) => isOfferInVkusnoMenu(offer, "regular")).map(({ id }) => id),
  ).toEqual([
    "regular",
    "vit-1091-menu-kombo-s-chiabattoy-s-tuntsom-2cacde002d",
    "legacy-regular",
    "legacy-both",
    "vit-calendar-2026-12-06-main",
    "other-brand",
  ]);
});
