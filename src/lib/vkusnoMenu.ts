import type { Offer } from "./api";
import sharedOfferIds from "./api/data/vkusno-shared-menu-offers.json";

export const VKUSNO_BRAND_ID = "brand-vkusno-i-tochka";
export const VKUSNO_MENU_SWITCH_HOUR = 10;
export const menuAvailabilityNote = /(?:^|\s+)(Публикуется для меню [^.\n]+\.)$/iu;
export const breakfastAvailabilityNote = /^Завтрак до 10:00\./iu;

export type VkusnoMenuPeriod = "breakfast" | "regular";

const sharedOffers = new Set(sharedOfferIds);
const breakfastPromotion = /^Только в этот день с \d{2}:\d{2} до 10:00[,.]/iu;
const moscowTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function getVkusnoMenuClock(now = new Date()): {
  period: VkusnoMenuPeriod;
  millisecondsToSwitch: number;
} {
  const [hours = 0, minutes = 0, seconds = 0] = moscowTime
    .formatToParts(now)
    .filter(({ type }) => type !== "literal")
    .map(({ value }) => Number(value));
  const breakfast = hours < VKUSNO_MENU_SWITCH_HOUR;
  const nextHour = breakfast ? VKUSNO_MENU_SWITCH_HOUR : 24;
  return {
    period: breakfast ? "breakfast" : "regular",
    millisecondsToSwitch:
      ((nextHour - hours) * 3600 - minutes * 60 - seconds) * 1000 - now.getUTCMilliseconds(),
  };
}

export function isOfferInVkusnoMenu(offer: Offer, period: VkusnoMenuPeriod): boolean {
  if (offer.brand.id !== VKUSNO_BRAND_ID || offer.is_demo) return true;

  const restrictions = offer.restrictions ?? "";
  if (breakfastAvailabilityNote.test(restrictions) || breakfastPromotion.test(restrictions)) {
    return period === "breakfast";
  }
  if (sharedOffers.has(offer.id)) return true;

  const availability = restrictions.match(menuAvailabilityNote)?.[1];
  if (availability) {
    return period === "breakfast"
      ? /меню завтрака/iu.test(availability)
      : /основного меню/iu.test(availability);
  }

  return period === "regular";
}
