import { describe, expect, it } from "vitest";

import { copy } from "@/lib/copy";
import { daysLeft, formatDate, formatPrice, isExpired, plural } from "@/lib/format";

const spaces = (value: string) => value.replace(/\s/g, " ");

describe("format", () => {
  it("formats prices as «1 200 ₽»", () => {
    expect(spaces(formatPrice(1200))).toBe("1 200 ₽");
    expect(spaces(formatPrice(99))).toBe("99 ₽");
  });

  it("formats dates as «31 дек»", () => {
    expect(formatDate("2026-12-31")).toBe("31 дек");
  });

  it("declines the results line", () => {
    const forms = ["предложение", "предложения", "предложений"] as const;
    expect(plural(1, forms)).toBe("предложение");
    expect(plural(3, forms)).toBe("предложения");
    expect(plural(6, forms)).toBe("предложений");
    expect(plural(11, forms)).toBe("предложений");
    expect(plural(21, forms)).toBe("предложение");
    expect(spaces(copy.catalog.found(6, 300))).toBe("Нашли 6 предложений до 300 ₽");
  });

  it("treats the last day as active and the next day as expired", () => {
    const now = new Date(2026, 10, 29, 15, 0);
    expect(daysLeft("2026-12-01", now)).toBe(2);
    expect(isExpired("2026-11-29", now)).toBe(false);
    expect(isExpired("2026-11-28", now)).toBe(true);
    expect(isExpired(null, now)).toBe(false);
  });
});
