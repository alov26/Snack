import { describe, expect, it } from "vitest";

import type { Offer } from "@/lib/api";
import { allDemo, buildCatalogCards, groupOffers, resolveOfferEmoji } from "@/lib/catalog";
import { isCityKnown } from "@/lib/config";
import { filterOffers } from "@/lib/filters";

const offer = (is_demo: boolean) => ({ is_demo }) as Offer;

describe("allDemo", () => {
  it("is true only when every offer in the results is a demo record", () => {
    expect(allDemo([offer(true), offer(true)])).toBe(true);
    expect(allDemo([offer(true), offer(false)])).toBe(false);
    expect(allDemo([])).toBe(false);
  });
});

describe("groupOffers", () => {
  const first: Offer = {
    id: "first",
    brand: { id: "rostics", name: "ROSTIC’S", logo_url: null, official_url: "https://rostics.ru" },
    title: "Кофе с пирожком",
    price: 133,
    old_price: 150,
    composition: ["Пирожок", "Кофе"],
    conditions:
      "Комбо из меню. Выберите ресторан ROSTIC’S по адресу 119334, Москва, улица Первая, 1 в приложении.",
    restrictions: "Предложение в ресторане.",
    city: "Москва",
    channels: ["app"],
    categories: ["drinks", "combo"],
    emoji: "☕🥧",
    valid_from: null,
    valid_to: null,
    source_url: "https://rostics.ru/product/123",
    checked_at: "2026-12-06",
    is_demo: false,
  };
  const second: Offer = {
    ...first,
    id: "second",
    conditions:
      "Комбо из меню. Выберите ресторан ROSTIC’S по адресу г. Москва, улица Вторая, 2 в приложении.",
  };

  it("keeps one card for the same current price and lists every distinct address", () => {
    const third = { ...second, id: "third", price: 145 };
    const repeatedAddress = { ...second, id: "repeated" };
    const result = groupOffers([first, { ...second, old_price: 160 }, repeatedAddress, third]);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: "first",
      conditions: "Комбо из меню. Выберите ресторан ROSTIC’S в приложении.",
      old_price: null,
      addresses: [
        { address: "Москва, улица Первая, 1", oldPrice: 150 },
        { address: "Москва, улица Вторая, 2", oldPrice: 160 },
      ],
      relatedOfferIds: ["first", "second", "repeated"],
    });
    expect(result[1]?.price).toBe(145);
    expect(first.old_price).toBe(150);
  });

  it("only groups addresses within the selected station's reach", () => {
    const nearby = filterOffers([first, second], {
      query: "",
      categories: [],
      brands: [],
      hiddenBrands: [],
      soon: false,
      metro: { id: "6.126", distances: new Map([[second.id, 52]]) },
    });

    expect(groupOffers(nearby)).toMatchObject([
      { id: second.id, addresses: [{ address: "Москва, улица Вторая, 2" }] },
    ]);
  });

  it("groups verified ROSTIC’S coupon sources while retaining store prices and links", () => {
    const coupon: Offer = {
      ...first,
      brand: { ...first.brand, id: "brand-rostics" },
      title: "Ростмастер и картошка",
      composition: ["Ростмастер", "Картофель Фри средний"],
      conditions:
        "Выберите купон 6536 в приложении или в киоске ROSTIC’S по адресу Москва, улица Первая, 1.",
      source_url: "https://rostics.ru/product/133480",
    };
    const alternate = {
      ...coupon,
      id: "alternate",
      price: 145,
      conditions: coupon.conditions.replace("Первая, 1", "Вторая, 2"),
      source_url: "https://rostics.ru/product/1269321",
    };
    const differentCoupon = {
      ...alternate,
      id: "different",
      conditions: alternate.conditions.replace("6536", "6537"),
    };
    const cards = groupOffers([coupon, alternate, differentCoupon], undefined, true);

    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      relatedOfferIds: ["first", "alternate"],
      priceRange: { min: 133, max: 145 },
      addresses: [
        { price: 133, sourceUrl: coupon.source_url },
        { price: 145, sourceUrl: alternate.source_url },
      ],
    });
    expect(groupOffers([coupon, alternate])).toHaveLength(2);
    expect(groupOffers([coupon, { ...alternate, price: coupon.price }])).toHaveLength(1);
  });

  it("groups the ROSTIC’S mini chicken combo and preserves its restaurant-specific sides", () => {
    const choices: Offer = {
      ...first,
      brand: { ...first.brand, id: "brand-rostics" },
      title: "Мини чикен комбо",
      source_url: "https://rostics.ru/product/1729447",
      price: 139,
      composition: ["Чикен мини-бургер", "Малый картофель на выбор", "Напиток на выбор 0,3"],
    };
    const fixed: Offer = {
      ...choices,
      id: "fixed",
      conditions:
        "Комбо из меню. Выберите ресторан ROSTIC’S по адресу 119607, Москва, Мичуринский проспект, вл. 27, 1 этаж в приложении.",
      composition: ["Чикен мини-бургер", "Картофель фри малый", "Напиток 0,3"],
    };
    const other = { ...fixed, id: "other", source_url: "https://rostics.ru/product/123" };
    const higher = { ...choices, id: "higher", price: 149, conditions: second.conditions };

    const cards = groupOffers([fixed, choices, other, higher], undefined, true);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      composition: choices.composition,
      priceRange: { min: 139, max: 149 },
      relatedOfferIds: ["fixed", "first", "higher"],
      addresses: [
        {
          address: "Москва, Мичуринский проспект, вл. 27, 1 этаж",
          price: 139,
          composition: fixed.composition,
        },
        { address: "Москва, улица Первая, 1", price: 139 },
        { address: "Москва, улица Вторая, 2", price: 149 },
      ],
    });
    expect(cards[0]?.menuVariantCount).toBeUndefined();
    expect(cards[1]?.id).toBe(other.id);
    expect(groupOffers([fixed, choices, higher]).map(({ price }) => price)).toEqual([139, 149]);
  });

  it("shows one Dodo product price range with all addresses in the city catalog", () => {
    const product = {
      ...first,
      brand: { ...first.brand, id: "brand-dodo-pizza" },
      title: "Пицца и напиток · от 349 ₽",
      price: 349,
      composition: ["Пепперони фреш", "Чай"],
      conditions: "Доставка через сайт «Додо Пиццы». Адрес меню: Москва, улица Первая, 1.",
      source_url: "https://dodopizza.ru/moscow/first/product/mini-picca-i-napitok",
    };
    const higher = {
      ...product,
      id: "higher",
      price: 375,
      title: "Пицца и напиток · от 375 ₽",
      conditions: "Доставка через сайт «Додо Пиццы». Адрес меню: Москва, улица Вторая, 2.",
      source_url: "https://dodopizza.ru/moscow/second/product/mini-picca-i-napitok",
    };
    const otherRecipe = { ...higher, id: "recipe", composition: ["Маргарита", "Чай"] };
    const [card, other] = buildCatalogCards([product, higher, otherRecipe], undefined, true);
    expect(card).toMatchObject({
      addressCount: 2,
      offer: {
        title: "Пицца и напиток",
        priceRange: { min: 349, max: 375 },
        relatedOfferIds: [product.id, higher.id],
        addresses: [
          { address: "Москва, улица Первая, 1", price: 349, sourceUrl: product.source_url },
          { address: "Москва, улица Вторая, 2", price: 375, sourceUrl: higher.source_url },
        ],
      },
    });
    expect(other?.offer.id).toBe("recipe");
    const nearby = buildCatalogCards(
      [product, higher],
      new Map([
        [product.id, 200],
        [higher.id, 450],
      ]),
    );
    expect(nearby.map(({ offer }) => [offer.price, offer.priceRange])).toEqual([
      [349, undefined],
      [375, undefined],
    ]);
  });

  it("combines Dodo delivery menus at the same starting price and keeps every restaurant link", () => {
    const firstMenu: Offer = {
      ...first,
      brand: { ...first.brand, id: "brand-dodo-pizza" },
      title: "Пицца и напиток · от 369 ₽",
      price: 369,
      composition: ["Пепперони фреш", "Клубничный мохито"],
      channels: ["delivery"],
      conditions: "Доставка через сайт «Додо Пиццы». Адрес меню: Москва, проспект Первый, 15с2.",
      source_url: "https://dodopizza.ru/moscow/first_1/product/mini-picca-i-napitok",
    };
    const secondMenu = {
      ...firstMenu,
      id: second.id,
      conditions: "Доставка через сайт «Додо Пиццы». Адрес меню: Москва, улица Вторая, 2.",
      source_url: "https://dodopizza.ru/kommunarka/second/product/mini-picca-i-napitok",
    };
    expect(groupOffers([firstMenu, secondMenu])).toMatchObject([
      {
        price: 369,
        conditions: "Доставка через сайт «Додо Пиццы».",
        addresses: [
          { address: "Москва, проспект Первый, 15с2", sourceUrl: firstMenu.source_url },
          { address: "Москва, улица Вторая, 2", sourceUrl: secondMenu.source_url },
        ],
      },
    ]);
    expect(groupOffers([firstMenu, { ...secondMenu, price: 395 }])).toHaveLength(2);
    expect(
      groupOffers([
        firstMenu,
        {
          ...secondMenu,
          source_url: secondMenu.source_url.replace(/mini-picca-i-napitok$/u, "other-combo"),
        },
      ]),
    ).toHaveLength(2);
  });

  it("shows the distance per address and lists the nearest address first", () => {
    const duplicate = { ...first, id: "duplicate" };
    const distances = new Map([
      [first.id, 1300],
      [second.id, 577],
      [duplicate.id, 1200],
    ]);

    expect(groupOffers([first, second, duplicate], distances)[0]?.addresses).toMatchObject([
      { address: "Москва, улица Вторая, 2", distanceMeters: 577 },
      { address: "Москва, улица Первая, 1", distanceMeters: 1200 },
    ]);
    expect(groupOffers([first, second])[0]?.addresses?.[0]?.distanceMeters).toBeUndefined();
  });

  it.each(["Купон", "Комбо"])("groups Burger King rows using the address in %s", (kind) => {
    const conditions = `${kind} из адресного меню. Получение в ресторане «Бургер Кинг»`;
    const common = { ...first, brand: { ...first.brand, id: "brand-burger-king" } };
    const addresses = ["Москва, бул Зубовский 17 стр 1", "Ленинский район МКАД 23 км вл 3"];
    const rows = addresses.map((address, index) => ({
      ...common,
      id: String(index),
      conditions: `${conditions} по адресу ${address}.`,
    }));
    expect(groupOffers(rows)).toMatchObject([
      { conditions: `${conditions}.`, addresses: addresses.map((address) => ({ address })) },
    ]);
  });

  it.each([
    { composition: ["Пирожок", "Чай"] },
    { channels: ["in_restaurant"] satisfies Offer["channels"] },
    { valid_to: "2026-12-07" },
    { restrictions: "Только в часы завтрака." },
    { source_url: "https://rostics.ru/product/456" },
    { conditions: "Выберите купон 1234 в ROSTIC’S по адресу Москва, улица Вторая, 2." },
    { conditions: "Комбо из меню для доставки. Проверьте цену по адресу Москва, улица Вторая, 2." },
    { is_demo: true },
  ])("keeps separate offers when the entries differ by %j", (changes) => {
    expect(groupOffers([first, { ...second, ...changes }])).toHaveLength(2);
  });

  it("keeps different coupon codes separate", () => {
    const coupons = [first, second].map((item, index) => ({
      ...item,
      conditions: `Выберите купон ${index + 1} в приложении ROSTIC’S по адресу Москва, улица Садовая, ${index + 1}.`,
    }));
    expect(groupOffers(coupons)).toHaveLength(2);
  });

  it("combines the same coupon across releases with equivalent availability notes", () => {
    const legacy = {
      ...first,
      conditions:
        "Выберите купон 8376 в приложении ROSTIC’S для ресторана по адресу Москва, проезд Первый, 1.",
      restrictions:
        "Цена для указанного ресторана. Сроки начала и окончания не опубликованы. Доступность уточняйте перед заказом.",
    };
    const current = {
      ...second,
      conditions: "Выберите купон 8376 в приложении ROSTIC’S по адресу Москва, проезд Второй, 2.",
      restrictions: "Даты действия не опубликованы. Доступность и цену проверьте при заказе.",
    };

    expect(groupOffers([legacy, current])).toHaveLength(1);
    expect(
      groupOffers([legacy, { ...current, restrictions: "Только в будние дни." }]),
    ).toHaveLength(2);
  });

  it("combines the same menu item while preserving restaurant-specific hours", () => {
    const brand = { ...first.brand, id: "brand-vkusno-i-tochka" };
    const common = "Тестовая сумма для указанного варианта.";
    const early = "Публикуется для меню завтрака (05:00—10:00).";
    const late = "Публикуется для меню завтрака (07:00—10:00).";
    const evening = "Публикуется для меню основного меню (10:00—22:00).";
    const firstMenu = {
      ...first,
      brand,
      conditions: "Комбо из меню предприятия по адресу Москва, улица Первая, 1.",
      restrictions: `${common} ${early}`,
    };
    const secondMenu = {
      ...second,
      brand,
      conditions: "Комбо из меню предприятия по адресу Москва, улица Вторая, 2.",
      restrictions: `${common} ${late}`,
    };

    const result = groupOffers([
      firstMenu,
      secondMenu,
      { ...firstMenu, id: "third", restrictions: `${common} ${evening}` },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.restrictions).toBe(common);
    expect(result[0]?.addresses).toMatchObject([
      { address: "Москва, улица Первая, 1", menuAvailability: [early, evening] },
      { address: "Москва, улица Вторая, 2", menuAvailability: [late] },
    ]);
    expect(
      groupOffers([firstMenu, { ...secondMenu, restrictions: `Только в приложении. ${late}` }]),
    ).toHaveLength(2);
  });

  it("lists breakfast and regular variants under one priced card for the same combo", () => {
    const menuUrl = "https://vkusnoitochka.ru/menu/kombo-obed_2/stripsy-7-sht-kombo";
    const standard: Offer = {
      ...first,
      brand: { ...first.brand, id: "brand-vkusno-i-tochka" },
      title: "Стрипсы (7 шт.) Комбо · стандартный",
      price: 539,
      composition: ["Стрипсы (7 шт.)", "Картофель на выбор", "Напиток на выбор"],
      conditions: "Комбо из меню предприятия по адресу Москва, улица Первая, 1.",
      restrictions: "Публикуется для меню основного меню (10:00—00:00).",
      source_url: `${menuUrl}_1`,
    };
    const breakfast: Offer = {
      ...standard,
      id: "breakfast",
      composition: ["Стрипсы (7 шт.)", "Средний картофель фри", "Напиток на выбор"],
      restrictions: "Публикуется для меню завтрака (05:00—10:00).",
      source_url: `${menuUrl}_3`,
    };

    const result = groupOffers([standard, breakfast]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      price: 539,
      menuVariantCount: 2,
      addresses: [
        {
          address: "Москва, улица Первая, 1",
          menuVariants: [
            { composition: standard.composition, sourceUrl: standard.source_url },
            { composition: breakfast.composition, sourceUrl: breakfast.source_url },
          ],
        },
      ],
    });
    expect(groupOffers([standard, { ...breakfast, price: 559 }])).toHaveLength(2);
    expect(
      groupOffers([standard, { ...breakfast, composition: ["Крылышки", "Средний картофель фри"] }]),
    ).toHaveLength(2);
  });

  it("groups seven-wing combos with the same price and both imported price notes", () => {
    const testPriceNote =
      "Тестовая сумма для указанного варианта; при изменении комплектации стоимость может отличаться.";
    const hours = "Публикуется для меню основного меню (10:00—00:00).";
    const regular: Offer = {
      ...first,
      brand: { ...first.brand, id: "brand-vkusno-i-tochka" },
      title: "Куриные крылышки (7 шт.) Комбо · стандартный",
      price: 580,
      composition: ["Куриные крылышки (7 шт.)", "Картофель на выбор", "Напиток на выбор"],
      conditions:
        "Комбо из основного меню предприятия «Вкусно — и точка» по адресу Москва, Манежная пл., д. 1.",
      restrictions:
        "Цена относится к указанному варианту. Стоимость может меняться при изменении комплектации.",
      emoji: "🍗🍟",
      source_url: "https://vkusnoitochka.ru/menu/kombo-obed_2/kurinye-krylyshki-7-sht-kombo_1",
    };
    const testPrice = {
      ...regular,
      id: "wings-gazetny",
      conditions:
        "Комбо из меню предприятия «Вкусно — и точка» по адресу Москва, Газетный переулок, дом 17.",
      restrictions: `${testPriceNote} ${hours}`,
      emoji: "🍗",
    };

    const result = groupOffers([regular, testPrice]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      price: 580,
      restrictions: testPriceNote,
      relatedOfferIds: [regular.id, testPrice.id],
      addresses: [
        { address: "Москва, Манежная пл., д. 1" },
        { address: "Москва, Газетный переулок, дом 17", menuAvailability: [hours] },
      ],
    });
    expect(groupOffers([regular, { ...testPrice, price: 589 }])).toHaveLength(2);
    expect(
      groupOffers([regular, { ...testPrice, restrictions: "Только в приложении." }]),
    ).toHaveLength(2);
  });

  function portionOffer(
    item: "Стрипсы" | "Наггетсы",
    quantity: number,
    price: number,
    street = "улица Первая, 1",
  ): Offer {
    const slug = item === "Стрипсы" ? "stripsy" : "naggetsy";
    const main = `${item} (${quantity} шт.)`;
    return {
      ...first,
      id: `${slug}-${quantity}-${price}-${street}`,
      brand: { ...first.brand, id: "brand-vkusno-i-tochka" },
      title: `${main} Комбо · стандартный`,
      composition: [main, "Картофель на выбор", "Напиток на выбор"],
      conditions: `Комбо из меню предприятия по адресу Москва, ${street}.`,
      source_url: `https://vkusnoitochka.ru/menu/kombo-obed_2/${slug}-${quantity}-sht-kombo_1`,
      price,
      old_price: null,
    };
  }

  it("recognizes addresses with an omitted dot or a space before the city comma", () => {
    const conditions = "Комбо из основного меню предприятия «Вкусно — и точка»";
    const rows = [
      { ...first, conditions: `${conditions} по адресу г Москва, ул Краснодарская, д. 71.` },
      { ...second, conditions: `${conditions} по адресу г. Москва ,Лермонтовский пр-кт, д. 19.` },
    ];
    expect(groupOffers(rows)).toMatchObject([
      {
        addresses: [
          { address: "Москва, ул Краснодарская, д. 71" },
          { address: "Москва, Лермонтовский пр-кт, д. 19" },
        ],
      },
    ]);
  });

  it("merges plain croissant aliases and keeps availability notes only at the relevant address", () => {
    const note = "Наличие набора уточняйте в этом ресторане.";
    const breakfast = "Завтрак до 10:00.";
    const restriction = "Цена относится к указанному варианту.";
    const firstLocation: Offer = {
      ...first,
      brand: { ...first.brand, id: "brand-vkusno-i-tochka" },
      title: "Комбо с классическим круассаном · 474 г",
      price: 205,
      composition: ["Круассан классический", "Напиток Кафе на выбор"],
      conditions: "Комбо из меню предприятия по адресу Москва, улица Первая, 1.",
      restrictions: restriction,
      source_url: "https://vkusnoitochka.ru/menu/kombo-obed_2/kombo-s-kruassanom",
    };
    const secondLocation: Offer = {
      ...firstLocation,
      id: second.id,
      title: "Круассан и напиток Кафе · 474 г",
      composition: ["Круассан", "Напиток Кафе на выбор"],
      conditions: "Комбо из основного меню предприятия по адресу Москва, улица Вторая, 2.",
      restrictions: `${breakfast} ${restriction} ${note}`,
      source_url: `${firstLocation.source_url}_1`,
    };

    const cards = groupOffers([firstLocation, secondLocation]);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      restrictions: restriction,
      relatedOfferIds: [firstLocation.id, secondLocation.id],
      addresses: [
        { address: "Москва, улица Первая, 1" },
        { address: "Москва, улица Вторая, 2", availabilityNotes: [breakfast, note] },
      ],
    });
    expect(cards[0]?.addresses?.[0]?.availabilityNotes).toBeUndefined();
    expect(cards[0]?.menuVariantCount).toBeUndefined();
    expect(groupOffers([firstLocation, { ...secondLocation, price: 208 }])).toHaveLength(2);
    expect(
      groupOffers([
        firstLocation,
        { ...secondLocation, composition: ["Круассан с шоколадом", "Напиток Кафе на выбор"] },
      ]),
    ).toHaveLength(2);
  });

  it("keeps strip portions together with the potato-choice wording from the regular release", () => {
    const rows = [
      portionOffer("Стрипсы", 3, 371),
      portionOffer("Стрипсы", 5, 505),
      portionOffer("Стрипсы", 7, 539),
    ].map((row) => ({
      ...row,
      title: `${row.title}, картофель на выбор`,
      conditions: row.conditions.replace("из меню", "из основного меню"),
    }));

    const cards = buildCatalogCards(rows);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.combo?.portions.map((portion) => portion.quantity)).toEqual([3, 5, 7]);
  });

  it("groups portions by combo with each exact price and its own addresses", () => {
    const strips3 = portionOffer("Стрипсы", 3, 371);
    const cheaper3 = portionOffer("Стрипсы", 3, 369);
    const strips5 = portionOffer("Стрипсы", 5, 505, "улица Вторая, 2");
    const strips7 = portionOffer("Стрипсы", 7, 539);
    const secondAddress7 = portionOffer("Стрипсы", 7, 539, "улица Вторая, 2");
    const nuggets6 = portionOffer("Наггетсы", 6, 303);
    const nuggets9 = portionOffer("Наггетсы", 9, 345);
    const result = buildCatalogCards(
      [strips7, secondAddress7, strips5, strips3, cheaper3, nuggets9, nuggets6],
      new Map([
        [strips7.id, 577],
        [secondAddress7.id, 1200],
        [cheaper3.id, 480],
      ]),
    );

    expect(result).toMatchObject([
      {
        offer: { id: strips7.id },
        addressCount: 2,
        distanceMeters: 480,
        combo: {
          family: "stripsy",
          portions: [
            { quantity: 3, offers: [{ price: 369 }, { price: 371 }] },
            { quantity: 5, offers: [{ price: 505 }] },
            {
              quantity: 7,
              offers: [
                {
                  price: 539,
                  relatedOfferIds: [strips7.id, secondAddress7.id],
                  addresses: [
                    { address: "Москва, улица Первая, 1" },
                    { address: "Москва, улица Вторая, 2" },
                  ],
                },
              ],
            },
          ],
        },
      },
      {
        combo: {
          family: "naggetsy",
          portions: [
            { quantity: 6, offers: [{ price: 303 }] },
            { quantity: 9, offers: [{ price: 345 }] },
          ],
        },
      },
    ]);
  });

  it("uses only filtered offers and keeps a lone portion or a different menu separate", () => {
    const strips3 = portionOffer("Стрипсы", 3, 371);
    const strips5 = portionOffer("Стрипсы", 5, 505);
    const strips7 = portionOffer("Стрипсы", 7, 539);
    const metro = { id: "5.104", distances: new Map([[strips3.id, 577]]) };
    const nearby = filterOffers([strips3, strips5, strips7], {
      query: "",
      brands: [],
      hiddenBrands: [],
      categories: [],
      soon: false,
      metro,
    });

    expect(buildCatalogCards(nearby, metro.distances)).toEqual([
      { offer: expect.objectContaining({ id: strips3.id }), addressCount: 1, distanceMeters: 577 },
    ]);
    expect(
      buildCatalogCards([
        strips3,
        { ...strips5, restrictions: "Только в приложении." },
        { ...strips7, brand: first.brand },
      ]).map(({ combo }) => combo),
    ).toEqual([undefined, undefined, undefined]);
  });
});

describe("resolveOfferEmoji", () => {
  it.each([
    ["2 рожка", "🥤", "🍦"],
    ["2 Мороженых с топпингом", "🥤", "🍦"],
    ["Кофе с пирожком", "🥤", "☕🥧"],
    ["Кофе c сиропом", "🥤", "☕"],
    ["Комбо с Классическим чизкейком · 525 г", "🥤", "🍰"],
    ["Комбо с Круассаном · 474 г", "🥤", "🥐"],
    ["Комбо Кофе с круассаном", "🍗", "☕🥐"],
    ["2 Молочных Шейка", "🥤", "🥤"],
    ["Комбо Кофе с Чикенбургером", "🍔", "🍔"],
    ["Пара со скидкой", null, null],
  ])("uses the right sticker for %s", (title, emoji, expected) => {
    expect(resolveOfferEmoji({ title, emoji, composition: [], is_demo: false })).toBe(expected);
  });

  it.each([
    ["Чизбургер комбо", ["Чизбургер", "2 картофеля фри"], "🍔🥤", "🍔🍟"],
    ["Наггетсы и снэк", ["Наггетсы", "Малый картофель фри"], "🍗", "🍗🍟"],
    ["Снэк и напиток", ["Баскет Фри", "Напиток на выбор"], "🥤", "🍟🥤"],
    ["Терияки ролл и картошка", ["Ролл с креветками", "Картофель фри"], "🌯", "🦐🍟"],
    ["Шримп Ролл Комбо", ["Картофель на выбор"], "🌯", "🌯🦐"],
    ["Сакура сет", ["Калифорния Креветка"], "🍣", "🍣🦐"],
    ["Комбо с печеньем", ["Печенье", "Капучино"], "🥤", "☕🍪"],
    ["Комбо к завтраку", ["Чизкейк", "Латте"], "🍰", "☕🍰"],
    ["Комбо с печеньем", ["Печенье", "Напиток Кафе на выбор"], "🥤", "🍪🥤"],
    ["Десерт Тирамису", ["Бисквит с кофейной пропиткой"], "🍰", "🍰"],
    ["Бургер-комбо", ["Картофель по-деревенски", "Лук фри"], "🍔", "🍔"],
  ])(
    "shows the relevant items from the composition of %s",
    (title, composition, emoji, expected) => {
      expect(resolveOfferEmoji({ title, emoji, composition, is_demo: false })).toBe(expected);
    },
  );

  it("keeps the sticker on demo records", () => {
    expect(
      resolveOfferEmoji({ title: "2 Рожка", emoji: "🥤", composition: [], is_demo: true }),
    ).toBe("🥤");
  });
});

describe("isCityKnown", () => {
  it("hides the city while it is empty or still the placeholder", () => {
    expect(isCityKnown("[ГОРОД]")).toBe(false);
    expect(isCityKnown("  ")).toBe(false);
    expect(isCityKnown("Казань")).toBe(true);
  });
});
