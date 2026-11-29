import type { Offer } from "./api";

/** Вся выдача учебная: бейдж на карточках заменяется одним баннером над подборкой. */
export function allDemo(offers: readonly Offer[]): boolean {
  return offers.length > 0 && offers.every((offer) => offer.is_demo);
}
