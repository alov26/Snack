import { todayIso } from "../format";
import type { Brand, Category, Channel, Offer } from "./types";

/** Все записи выдуманные и учебные: реальных сетей и акций здесь нет. */
const BRANDS = {
  a: { id: "brand-a", name: "Сеть А", logo_url: null, official_url: "https://example.com/brand-a" },
  b: { id: "brand-b", name: "Сеть Б", logo_url: null, official_url: "https://example.com/brand-b" },
  c: { id: "brand-c", name: "Сеть В", logo_url: null, official_url: "https://example.com/brand-c" },
  d: { id: "brand-d", name: "Сеть Г", logo_url: null, official_url: "https://example.com/brand-d" },
} satisfies Record<string, Brand>;

/** null — город берётся из CITY_LABEL в интерфейсе. */
const MOCK_CITY: string | null = null;

function shiftDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return todayIso(date);
}

interface Seed {
  brand: Brand;
  title: string;
  price: number;
  old_price?: number;
  composition: string[];
  conditions: string;
  restrictions?: string;
  channels: Channel[];
  categories: Category[];
  emoji: string;
  /** Через сколько дней заканчивается; null — бессрочно. */
  endsInDays: number | null;
  checkedDaysAgo: number;
}

const SEEDS: Seed[] = [
  {
    brand: BRANDS.a,
    title: "Комбо «Перемена»",
    price: 99,
    composition: ["Мини-бургер с курицей", "Чай 0,3 л"],
    conditions: "По промокоду в приложении сети. Один набор на один заказ.",
    restrictions: "Не суммируется с другими акциями.",
    channels: ["app"],
    categories: ["burgers", "combo"],
    emoji: "🍔🍵",
    endsInDays: 24,
    checkedDaysAgo: 0,
  },
  {
    brand: BRANDS.b,
    title: "Ролл и напиток",
    price: 149,
    old_price: 199,
    composition: ["Ролл с курицей", "Газированный напиток 0,4 л"],
    conditions: "В будни с 12:00 до 16:00 при заказе на кассе.",
    channels: ["in_restaurant", "takeaway"],
    categories: ["rolls"],
    emoji: "🌯🥤",
    endsInDays: 18,
    checkedDaysAgo: 1,
  },
  {
    brand: BRANDS.c,
    title: "Кусок пиццы и чай",
    price: 179,
    composition: ["Кусок пиццы «Маргарита»", "Чай 0,3 л"],
    conditions: "Действует при заказе навынос. Вкус пиццы — на выбор из трёх.",
    channels: ["takeaway"],
    categories: ["pizza"],
    emoji: "🍕🍵",
    endsInDays: 2,
    checkedDaysAgo: 0,
  },
  {
    brand: BRANDS.d,
    title: "Бургер-сет «Пара»",
    price: 219,
    composition: ["Чизбургер", "Картофель фри малый", "Соус на выбор"],
    conditions: "Действует весь день. При доставке — от суммы заказа 500 ₽.",
    restrictions: "Стоимость доставки оплачивается отдельно.",
    channels: ["in_restaurant", "delivery"],
    categories: ["burgers", "combo"],
    emoji: "🍔🍟",
    endsInDays: 31,
    checkedDaysAgo: 2,
  },
  {
    brand: BRANDS.a,
    title: "Большой перекус",
    price: 249,
    composition: ["Бургер с говядиной", "Картофель фри средний", "Напиток 0,4 л"],
    conditions: "Постоянное предложение в приложении сети.",
    channels: ["app", "in_restaurant"],
    categories: ["burgers", "combo"],
    emoji: "🍔🍟",
    endsInDays: null,
    checkedDaysAgo: 1,
  },
  {
    brand: BRANDS.b,
    title: "Студенческий обед",
    price: 299,
    old_price: 380,
    composition: ["Суп дня", "Ролл с овощами", "Морс 0,3 л"],
    conditions: "При предъявлении студенческого билета или школьной карты.",
    restrictions: "Только в будни до 17:00.",
    channels: ["in_restaurant"],
    categories: ["rolls", "combo"],
    emoji: "🌯🥤",
    endsInDays: 40,
    checkedDaysAgo: 0,
  },
  {
    brand: BRANDS.c,
    title: "Завтрак «Первая пара»",
    price: 189,
    composition: ["Сэндвич с омлетом", "Кофе 0,2 л"],
    conditions: "С 8:00 до 11:00 при заказе в ресторане.",
    channels: ["in_restaurant"],
    categories: ["drinks", "combo"],
    emoji: "🥪☕",
    endsInDays: -5,
    checkedDaysAgo: 6,
  },
  {
    brand: BRANDS.d,
    title: "Двойной сет",
    price: 349,
    composition: ["Два бургера с курицей", "Картофель фри большой"],
    conditions: "При заказе через приложение или на кассе.",
    channels: ["app", "in_restaurant"],
    categories: ["burgers", "chicken", "combo"],
    emoji: "🍔🍟",
    endsInDays: 12,
    checkedDaysAgo: 1,
  },
  {
    brand: BRANDS.a,
    title: "Коробка на двоих",
    price: 399,
    composition: ["Два бургера", "Наггетсы 6 шт.", "Два напитка 0,4 л"],
    conditions: "Действует при заказе навынос и в доставке.",
    restrictions: "В доставке — от суммы заказа 600 ₽.",
    channels: ["takeaway", "delivery"],
    categories: ["burgers", "chicken", "combo"],
    emoji: "🍔🍗",
    endsInDays: 20,
    checkedDaysAgo: 2,
  },
  {
    brand: BRANDS.b,
    title: "Роллы на компанию",
    price: 459,
    composition: ["Три ролла на выбор", "Картофельные дольки", "Соус"],
    conditions: "Один набор на один заказ в ресторане.",
    channels: ["in_restaurant", "takeaway"],
    categories: ["rolls", "combo"],
    emoji: "🌯🍟",
    endsInDays: 15,
    checkedDaysAgo: 0,
  },
  {
    brand: BRANDS.c,
    title: "Пицца целиком",
    price: 549,
    composition: ["Пицца 30 см на выбор", "Напиток 1 л"],
    conditions: "По промокоду в приложении, при самовывозе.",
    restrictions: "Не действует в праздничные дни.",
    channels: ["app", "takeaway"],
    categories: ["pizza", "drinks"],
    emoji: "🍕🥤",
    endsInDays: 27,
    checkedDaysAgo: 1,
  },
  {
    brand: BRANDS.d,
    title: "Сет «Вся группа»",
    price: 650,
    composition: ["Четыре бургера", "Два картофеля фри", "Наггетсы 9 шт."],
    conditions: "Только доставка. Время доставки зависит от адреса.",
    restrictions: "Стоимость доставки оплачивается отдельно.",
    channels: ["delivery"],
    categories: ["burgers", "chicken", "combo"],
    emoji: "🍔🍗",
    endsInDays: 9,
    checkedDaysAgo: 2,
  },
];

let cache: Offer[] | null = null;

/** Строится лениво: даты считаются от текущего дня. */
export function getMockOffers(): Offer[] {
  if (cache) return cache;
  cache = SEEDS.map((seed, index) => {
    const number = index + 1;
    return {
      id: `offer-${number}`,
      brand: seed.brand,
      title: seed.title,
      price: seed.price,
      old_price: seed.old_price ?? null,
      composition: seed.composition,
      conditions: seed.conditions,
      restrictions: seed.restrictions ?? null,
      city: MOCK_CITY,
      channels: seed.channels,
      categories: seed.categories,
      emoji: seed.emoji,
      valid_from: shiftDays(-30),
      valid_to: seed.endsInDays === null ? null : shiftDays(seed.endsInDays),
      source_url: `https://example.com/offer-${number}`,
      checked_at: shiftDays(-seed.checkedDaysAgo),
      is_demo: true,
    };
  });
  return cache;
}
