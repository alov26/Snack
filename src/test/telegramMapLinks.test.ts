import { describe, expect, it } from "vitest";

import { telegramMapLinks } from "../../backend/supabase/functions/telegram-send/maps";

describe("Telegram map links", () => {
  it("uses coordinates for the selected restaurant in the correct order", () => {
    const links = telegramMapLinks(
      "bk-367-7252b5c604138982",
      "Москва, бул Зубовский 17 стр 1",
      "Москва",
    );

    expect(links).toEqual([
      {
        title: "Построить маршрут",
        url: "https://yandex.ru/maps/?rtext=~55.7363%2C37.591&rtt=auto",
      },
      {
        title: "Открыть точку на карте",
        url: "https://yandex.ru/maps/?ll=37.591%2C55.7363&pt=37.591%2C55.7363&z=17",
      },
    ]);
  });

  it("uses existing restaurant coordinates for older offer identifiers", () => {
    const legacy = telegramMapLinks("rostics-krasnobogatyrskaya-13-app-130781", "Адрес", "Москва");
    const canonical = telegramMapLinks("rostics-74021801-coupon-130781", "Адрес", "Москва");

    expect(legacy).toHaveLength(2);
    expect(legacy).toEqual(canonical);
  });

  it("opens address search when the restaurant has no verified coordinates", () => {
    const links = telegramMapLinks("unknown-offer", "Тверская ул., 18", "Москва");

    expect(links).toHaveLength(1);
    expect(links[0]?.title).toBe("Найти адрес на карте");
    expect(new URL(links[0]!.url).searchParams.get("text")).toBe("Москва, Тверская ул., 18");
  });
});
