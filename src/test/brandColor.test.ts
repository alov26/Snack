import { describe, expect, it } from "vitest";

import type { Brand } from "@/lib/api";
import { brandColor } from "@/lib/brandColor";

const brand = (id: string, color?: string): Brand => ({
  id,
  name: id,
  logo_url: null,
  official_url: "https://example.com",
  ...(color ? { color } : {}),
});

describe("brandColor", () => {
  it("gives every known chain its own color", () => {
    const ids = [
      "brand-vkusno-i-tochka",
      "brand-burger-king",
      "brand-rostics",
      "brand-dodo-pizza",
      "brand-sushi-wok",
    ];
    const colors = ids.map((id) => brandColor(brand(id)));
    expect(new Set(colors).size).toBe(ids.length);
  });

  it("prefers the color set by the backend", () => {
    expect(brandColor(brand("brand-burger-king", "#123456"))).toBe("#123456");
  });

  it("is stable for an unknown chain", () => {
    expect(brandColor(brand("brand-new"))).toBe(brandColor(brand("brand-new")));
  });
});
