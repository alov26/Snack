import { describe, expect, it } from "vitest";

import type { Offer } from "@/lib/api";
import { allDemo } from "@/lib/catalog";
import { isCityKnown } from "@/lib/config";

const offer = (is_demo: boolean) => ({ is_demo }) as Offer;

describe("allDemo", () => {
  it("is true only when every offer in the results is a demo record", () => {
    expect(allDemo([offer(true), offer(true)])).toBe(true);
    expect(allDemo([offer(true), offer(false)])).toBe(false);
    expect(allDemo([])).toBe(false);
  });
});

describe("isCityKnown", () => {
  it("hides the city while it is empty or still the placeholder", () => {
    expect(isCityKnown("[ГОРОД]")).toBe(false);
    expect(isCityKnown("  ")).toBe(false);
    expect(isCityKnown("Казань")).toBe(true);
  });
});
