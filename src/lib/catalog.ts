import type { CatalogBudgetStats, Offer, OfferAddress } from "./api/types";
import { getOffersDataMode } from "./config";
import { nearestOfferDistance } from "./metro";
import {
  breakfastAvailabilityNote,
  isOfferInVkusnoMenu,
  menuAvailabilityNote,
  VKUSNO_BRAND_ID,
  type VkusnoMenuPeriod,
} from "./vkusnoMenu";

/** Вся выдача учебная: бейдж на карточках заменяется одним баннером над подборкой. */
export function allDemo(offers: readonly Offer[]): boolean {
  return offers.length > 0 && offers.every((offer) => offer.is_demo);
}

function normalize(text: string) {
  return text.trim().toLowerCase().replace(/\s+/gu, " ").replaceAll("ё", "е");
}

// Адрес в проверенных форматах импорта расположен в конце текста условий.
const addressCondition =
  /^(?<conditions>(?:Комбо из (?:основного )?меню|Выберите купон)[^\n]*?)\s+по адресу\s+(?<address>[^\n]+?)(?<suffix>\s+в приложении)?\.$/iu;
const burgerKingAddressCondition =
  /^(?<conditions>(?:Комбо|Купон) из адресного меню\. Получение в ресторане «Бургер Кинг»)\s+по адресу\s+(?<address>[^\n]+)\.$/iu;
const dodoAddressCondition =
  /^(?<conditions>Доставка через сайт «Додо Пиццы»)\.\s+Адрес меню:\s+(?<address>[^\n]+)\.$/iu;
const DODO_BRAND_ID = "brand-dodo-pizza";

export function readOfferAddress(offer: Offer) {
  if (offer.is_demo || !offer.city) return null;

  const source = offer.conditions.trim();
  const burgerKingMatch =
    offer.brand.id === "brand-burger-king" ? burgerKingAddressCondition.exec(source) : null;
  const match =
    burgerKingMatch ??
    (offer.brand.id === DODO_BRAND_ID ? dodoAddressCondition : addressCondition).exec(source);
  const { address, conditions, suffix } = match?.groups ?? {};
  if (!address || !conditions) return null;

  const location = address
    .replace(/^(?:\d{6},\s*)?(?:г(?:\.\s*|\s+))?/iu, "")
    .trim()
    .replace(/^([^,]+?)\s*,\s*/u, "$1, ");
  if (!burgerKingMatch && !normalize(location).startsWith(`${normalize(offer.city)},`)) return null;

  return { address: location, conditions: `${conditions}${suffix ?? ""}.` };
}

type AddressedOffer = Offer & Required<Pick<Offer, "addresses" | "relatedOfferIds">>;

// Эти тексты в разных выпусках описывают купон без опубликованного срока.
const couponAvailabilityNotes = new Set([
  "цена для указанного ресторана. сроки начала и окончания не опубликованы. доступность уточняйте перед заказом.",
  "цена проверена для указанного ресторана. срок в списке купонов не опубликован. доступность уточняйте перед заказом.",
  "даты действия не опубликованы. доступность и цену проверьте при заказе.",
]);

const testComboPriceNote = normalize(
  "Тестовая сумма для указанного варианта; при изменении комплектации стоимость может отличаться.",
);
const regularComboPriceNote = normalize(
  "Цена относится к указанному варианту. Стоимость может меняться при изменении комплектации.",
);

function comparableComboRestrictions(restrictions: string) {
  return restrictions === testComboPriceNote ? regularComboPriceNote : restrictions;
}

function comparableComboConditions(conditions: string) {
  return conditions.replace(/^комбо из основного меню(?=[ .]|$)/u, "комбо из меню");
}

const restaurantAvailabilityNote = /(?:^|\s+)(Наличие набора уточняйте в этом ресторане\.)$/iu;
const croissantMenuTitles = new Set([
  "комбо с круассаном · 474 г",
  "комбо с классическим круассаном · 474 г",
  "круассан и напиток кафе · 474 г",
]);

function isSamePlainCroissantCombo(offer: Offer, family: string | undefined, title: string) {
  if (family !== "kombo-s-kruassanom" || !croissantMenuTitles.has(title)) return false;
  const item = normalize(offer.composition[0] ?? "");
  const drink = normalize(offer.composition[1] ?? "");
  return (
    offer.composition.length === 2 &&
    (item === "круассан" || item === "круассан классический") &&
    drink === "напиток кафе на выбор"
  );
}

export function getMenuOfferFamily(offer: Offer): string | undefined {
  if (offer.brand.id !== VKUSNO_BRAND_ID || !offer.composition[0]) return undefined;

  // Публикации одного комбо для разных меню отличаются числовым суффиксом URL.
  return /^https:\/\/(?:www\.)?vkusnoitochka\.ru\/menu\/kombo-obed_2\/([a-z0-9-]+)(?:_\d+)?\/?$/iu.exec(
    offer.source_url,
  )?.[1];
}

export function getDodoProductSlug(offer: Offer): string | undefined {
  if (offer.brand.id !== DODO_BRAND_ID) return undefined;
  return /^https:\/\/dodopizza\.ru\/[a-z0-9-]+\/[a-z0-9_-]+\/product\/([a-z0-9-]+)$/u.exec(
    offer.source_url,
  )?.[1];
}

const rosticsCouponSources = [
  ["5567", "130722", "1272025"],
  ["6536", "133480", "1269321"],
  ["7136", "234332", "1269359"],
  ["8594", "1095963", "1096115"],
].map(([code, ...productIds]) => ({
  code,
  urls: productIds.map((id) => `https://rostics.ru/product/${id}`),
}));

export function getRosticsCouponSources(offer: Offer): readonly string[] | undefined {
  if (offer.brand.id !== "brand-rostics") return undefined;
  const code = /^выберите купон (\d+) /u.exec(normalize(offer.conditions))?.[1];
  return rosticsCouponSources.find(
    (coupon) => coupon.code === code && coupon.urls.includes(offer.source_url),
  )?.urls;
}

function compositionKey(composition: readonly string[]) {
  return JSON.stringify(composition.map(normalize).sort());
}

const miniChickenChoice = compositionKey([
  "Чикен мини-бургер",
  "Малый картофель на выбор",
  "Напиток на выбор 0,3",
]);
const miniChickenFixed = compositionKey([
  "Чикен мини-бургер",
  "Картофель фри малый",
  "Напиток 0,3",
]);

export function groupOffers(
  offers: readonly Offer[],
  distances?: ReadonlyMap<string, number>,
  mergePrices = false,
): Offer[] {
  const groups = new Map<
    string,
    {
      card: AddressedOffer;
      ids: Set<string>;
      addresses: Map<string, OfferAddress>;
      compositions: Set<string>;
    }
  >();
  const cards: Offer[] = [];

  for (const offer of offers) {
    const location = readOfferAddress(offer);
    if (!location) {
      cards.push(offer);
      continue;
    }

    const menuFamily = getMenuOfferFamily(offer);
    const dodoProduct = getDodoProductSlug(offer);
    const couponSources = getRosticsCouponSources(offer);
    const normalizedConditions = normalize(location.conditions);
    const conditions = menuFamily
      ? comparableComboConditions(normalizedConditions)
      : normalizedConditions;
    const coupon = conditions.startsWith("выберите купон ");
    const menuNote =
      offer.brand.id === VKUSNO_BRAND_ID
        ? (offer.restrictions ?? "").match(menuAvailabilityNote)
        : null;
    const menuAvailability = menuNote?.[1];
    const restrictionsWithoutHours = (offer.restrictions ?? "").replace(menuNote?.[0] ?? "", "");
    const restaurantNote = menuFamily
      ? restrictionsWithoutHours.match(restaurantAvailabilityNote)
      : null;
    const breakfastNote = menuFamily
      ? restrictionsWithoutHours.match(breakfastAvailabilityNote)
      : null;
    const availabilityNotes = [breakfastNote?.[0], restaurantNote?.[1]].filter(
      (note): note is string => note !== undefined,
    );
    const sharedRestrictions =
      restrictionsWithoutHours
        .replace(restaurantNote?.[0] ?? "", "")
        .replace(breakfastNote?.[0] ?? "", "")
        .trim() || null;
    const restrictions = normalize(sharedRestrictions ?? "");
    const composition = compositionKey(offer.composition);
    // Dodo includes each restaurant's starting price in the imported title.
    const productTitle =
      mergePrices && dodoProduct
        ? offer.title.replace(/\s*·\s*от\s*[\d\s]+₽\s*$/iu, "").trim()
        : offer.title;
    const title = normalize(productTitle);
    // One ROSTIC’S product is listed with fixed sides at one restaurant.
    const miniChicken =
      offer.brand.id === "brand-rostics" &&
      offer.source_url === "https://rostics.ru/product/1729447" &&
      title === "мини чикен комбо" &&
      (composition === miniChickenChoice || composition === miniChickenFixed);
    // Keep the per-price options and favorite buttons that already exist for these portions.
    const combinePrices = mergePrices && !getComboPortion(offer, menuFamily);
    const plainCroissant = isSamePlainCroissantCombo(offer, menuFamily, title);
    const comparableComposition = plainCroissant
      ? compositionKey(["круассан", "напиток кафе на выбор"])
      : miniChicken
        ? miniChickenChoice
        : composition;
    const key = JSON.stringify([
      offer.brand.id,
      offer.city,
      plainCroissant ? "комбо с круассаном · 474 г" : title,
      combinePrices ? null : offer.price,
      plainCroissant
        ? comparableComposition
        : menuFamily
          ? normalize(offer.composition[0] ?? "")
          : comparableComposition,
      [...offer.channels].sort(),
      [...offer.categories].sort(),
      offer.valid_from,
      offer.valid_to,
      coupon ? conditions.replace(/ для ресторана\.$/u, ".") : conditions,
      menuFamily
        ? comparableComboRestrictions(restrictions)
        : coupon && couponAvailabilityNotes.has(restrictions)
          ? "даты действия не опубликованы"
          : restrictions,
      dodoProduct ?? menuFamily ?? couponSources?.[0] ?? offer.source_url,
    ]);
    const variant = menuFamily
      ? {
          composition: offer.composition,
          sourceUrl: offer.source_url,
          availability: menuAvailability ?? null,
        }
      : undefined;
    const distanceMeters = distances?.get(offer.id);
    const address: OfferAddress = {
      address: location.address,
      ...(combinePrices ? { price: offer.price } : {}),
      oldPrice: offer.old_price,
      ...(miniChicken && composition === miniChickenFixed
        ? { composition: offer.composition }
        : {}),
      ...(dodoProduct || couponSources ? { sourceUrl: offer.source_url } : {}),
      ...(distanceMeters !== undefined ? { distanceMeters } : {}),
      ...(menuAvailability ? { menuAvailability: [menuAvailability] } : {}),
      ...(availabilityNotes.length ? { availabilityNotes } : {}),
      ...(variant ? { menuVariants: [variant] } : {}),
    };
    const addressKey = JSON.stringify([normalize(address.address), address.price]);
    const group = groups.get(key);

    if (!group) {
      const first = {
        ...offer,
        conditions: location.conditions,
        restrictions: sharedRestrictions,
        addresses: [address],
        relatedOfferIds: [offer.id],
      };
      groups.set(key, {
        card: first,
        ids: new Set([offer.id]),
        addresses: new Map([[addressKey, address]]),
        compositions: new Set([comparableComposition]),
      });
      cards.push(first);
      continue;
    }

    const { card, ids, addresses, compositions } = group;
    if (ids.has(offer.id)) continue;
    ids.add(offer.id);
    card.relatedOfferIds.push(offer.id);
    if (combinePrices && offer.price !== card.price) {
      card.priceRange = {
        min: Math.min(card.priceRange?.min ?? card.price, offer.price),
        max: Math.max(card.priceRange?.max ?? card.price, offer.price),
      };
      if (dodoProduct) card.title = productTitle;
    }
    // Оставляем пометку о тестовой сумме, если она есть хотя бы у одного адреса.
    if (menuFamily && restrictions === testComboPriceNote) card.restrictions = sharedRestrictions;
    if (miniChicken && composition === miniChickenChoice) card.composition = offer.composition;
    compositions.add(comparableComposition);
    if (compositions.size > 1) card.menuVariantCount = compositions.size;

    const existingAddress = addresses.get(addressKey);
    if (!existingAddress) {
      addresses.set(addressKey, address);
      card.addresses.push(address);
    } else {
      if (address.composition) existingAddress.composition = address.composition;
      if (
        distanceMeters !== undefined &&
        distanceMeters < (existingAddress.distanceMeters ?? Infinity)
      ) {
        existingAddress.distanceMeters = distanceMeters;
      }
      if (menuAvailability && !existingAddress.menuAvailability?.includes(menuAvailability)) {
        existingAddress.menuAvailability = [
          ...(existingAddress.menuAvailability ?? []),
          menuAvailability,
        ];
      }
      if (availabilityNotes.length) {
        existingAddress.availabilityNotes = [
          ...new Set([...(existingAddress.availabilityNotes ?? []), ...availabilityNotes]),
        ];
      }
      if (
        variant &&
        !existingAddress.menuVariants?.some(
          (item) =>
            item.sourceUrl === variant.sourceUrl &&
            item.availability === variant.availability &&
            compositionKey(item.composition) === composition,
        )
      ) {
        existingAddress.menuVariants = [...(existingAddress.menuVariants ?? []), variant];
      }
    }
    if (card.priceRange || card.old_price !== offer.old_price) card.old_price = null;
    if (offer.checked_at < card.checked_at) card.checked_at = offer.checked_at;
  }

  if (distances) {
    for (const { card } of groups.values()) {
      card.addresses.sort(
        (a, b) => (a.distanceMeters ?? Number.MAX_VALUE) - (b.distanceMeters ?? Number.MAX_VALUE),
      );
    }
  }

  return cards;
}

type ComboFamily = "stripsy" | "naggetsy";

export interface ComboPortion {
  quantity: number;
  offers: Offer[];
}

export interface CatalogCard {
  offer: Offer;
  combo?: { family: ComboFamily; portions: ComboPortion[] };
  addressCount: number;
  distanceMeters: number | undefined;
}

function getComboPortion(
  offer: Offer,
  slug?: string,
): { family: ComboFamily; quantity: number } | undefined {
  const match = /^(stripsy-(3|5|7)|naggetsy-(6|9))-sht-kombo$/u.exec(slug ?? "");
  if (!match) return undefined;

  const family = match[2] ? "stripsy" : "naggetsy";
  const quantity = Number(match[2] ?? match[3]);
  const item = family === "stripsy" ? "стрипсы" : "наггетсы";
  const standardTitle = `${item} (${quantity} шт.) комбо · стандартный`;
  const title = normalize(offer.title);
  const potatoChoiceTitle =
    family === "stripsy" && title === `${standardTitle}, картофель на выбор`;
  if (
    (title !== standardTitle && !potatoChoiceTitle) ||
    normalize(offer.composition[0] ?? "") !== `${item} (${quantity} шт.)`
  ) {
    return undefined;
  }
  return { family, quantity };
}

export function readComboPortion(offer: Offer) {
  return offer.addresses?.length ? getComboPortion(offer, getMenuOfferFamily(offer)) : undefined;
}

/** Сохраняем точную цену и адреса каждой позиции внутри карточки с порциями. */
export function buildCatalogCards(
  offers: readonly Offer[],
  distances?: ReadonlyMap<string, number>,
  mergePrices = false,
): CatalogCard[] {
  const cards: CatalogCard[] = [];
  const combos = new Map<
    string,
    {
      card: CatalogCard;
      family: ComboFamily;
      portions: Map<number, ComboPortion>;
      addresses: Set<string>;
    }
  >();

  for (const offer of groupOffers(offers, undefined, mergePrices)) {
    const distanceMeters = distances
      ? nearestOfferDistance(offer.relatedOfferIds ?? [offer.id], distances)
      : undefined;
    const portion = readComboPortion(offer);
    if (!portion) {
      const addressCount = offer.priceRange
        ? new Set(offer.addresses?.map(({ address }) => normalize(address))).size
        : (offer.addresses?.length ?? 0);
      cards.push({ offer, addressCount, distanceMeters });
      continue;
    }

    const key = JSON.stringify([
      portion.family,
      offer.city,
      [...offer.channels].sort(),
      [...offer.categories].sort(),
      offer.valid_from,
      offer.valid_to,
      comparableComboConditions(normalize(offer.conditions)),
      comparableComboRestrictions(normalize(offer.restrictions ?? "")),
    ]);
    let group = combos.get(key);
    if (!group) {
      const card = { offer, addressCount: 0, distanceMeters };
      group = { card, family: portion.family, portions: new Map(), addresses: new Set() };
      combos.set(key, group);
      cards.push(card);
    }

    const { card, portions, addresses } = group;
    for (const { address } of offer.addresses ?? []) addresses.add(normalize(address));
    card.addressCount = addresses.size;
    if (distanceMeters !== undefined && distanceMeters < (card.distanceMeters ?? Infinity)) {
      card.distanceMeters = distanceMeters;
    }

    const existing = portions.get(portion.quantity);
    if (existing) existing.offers.push(offer);
    else portions.set(portion.quantity, { quantity: portion.quantity, offers: [offer] });
  }

  for (const { card, family, portions } of combos.values()) {
    const options = [...portions.values()].sort((a, b) => a.quantity - b.quantity);
    if (options.length === 1 && options[0]?.offers.length === 1) continue;
    for (const portion of options) {
      portion.offers.sort((a, b) => a.price - b.price);
    }
    card.combo = { family, portions: options };
  }

  return cards;
}

export function getCatalogBudgetStats(
  offers: readonly Offer[],
  menuPeriod: VkusnoMenuPeriod,
  mergePrices = false,
): CatalogBudgetStats {
  const available = offers.filter((offer) => isOfferInVkusnoMenu(offer, menuPeriod));
  return {
    count: buildCatalogCards(available, undefined, mergePrices).length,
    dataMode: getOffersDataMode(available),
  };
}

const dessertStickers = [
  [/(?:^|[^\p{L}])морожен|вафельн.*рожк|^\s*\d+\s+рожк|айс[\s-]+микс/iu, "🍦"],
  [/круассан/iu, "🥐"],
  [/пирож(?:ок|к)|пирог|крамбл|тарт/iu, "🥧"],
  [/капкейк/iu, "🧁"],
  [/чизкейк|профитрол|пирожн|торт(?!иль)|творожник|тирамису|десерт(?:ом|а|ы)?(?!\p{L})/iu, "🍰"],
  [/печень[ея]|орешк/iu, "🍪"],
] as const;

const friesPattern = /(?:картофел\p{L}*|картошк\p{L}*|баскет)[\s-]+фри(?!\p{L})|^\s*фри\s*$/iu;
const shrimpPattern = /(?:^|[^\p{L}])(?:кревет(?:к|ок)|шримп)/iu;
const coffeePattern = /(?:^|[^\p{L}])(?:кофе|капучино|латте|американо|эспрессо|раф)(?!\p{L})/iu;
const cafeDrinkChoicePattern = /напиток кафе на выбор/iu;
const bubbleTeaPattern = /бабл[\s-]+(?:ти|айс кофе)/iu;
const stickerSegmenter = new Intl.Segmenter();

export function resolveOfferEmoji({
  title,
  composition,
  emoji,
  is_demo,
}: Pick<Offer, "title" | "composition" | "emoji" | "is_demo">): Offer["emoji"] {
  if (is_demo) return emoji;

  const menuItems = [title, ...composition];
  const hasFries = menuItems.some((item) => friesPattern.test(item));
  const hasShrimp = menuItems.some((item) => shrimpPattern.test(item));
  if (hasFries || hasShrimp) {
    const mainSticker = emoji ? stickerSegmenter.segment(emoji).containing(0)?.segment : undefined;
    if (hasShrimp && hasFries) return "🦐🍟";
    if (hasFries && mainSticker === "🥤") return "🍟🥤";

    const extraSticker = hasShrimp ? "🦐" : "🍟";
    return mainSticker && mainSticker !== extraSticker ? mainSticker + extraSticker : extraSticker;
  }

  const hasCoffee = menuItems.some((item) => coffeePattern.test(item));
  const dessert = dessertStickers.find(([pattern]) => pattern.test(title))?.[1];
  const dessertWithCoffee = hasCoffee
    ? (dessert ??
      dessertStickers.find(([pattern]) => composition.some((item) => pattern.test(item)))?.[1])
    : undefined;
  if (dessertWithCoffee) return "☕" + dessertWithCoffee;

  // Импортированный каталог использует общий значок для напитков и десертов.
  if (emoji !== "🥤") return emoji;
  if (dessert && composition.some((item) => cafeDrinkChoicePattern.test(item)))
    return dessert + emoji;
  if (dessert) return dessert;
  if (bubbleTeaPattern.test(title)) return "🧋";
  return hasCoffee ? "☕" : emoji;
}
