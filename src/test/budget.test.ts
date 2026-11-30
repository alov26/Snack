import { describe, expect, it } from "vitest";

import { validateBudget } from "@/lib/budget";

describe("validateBudget", () => {
  it("accepts whole numbers from 1 to 10000", () => {
    expect(validateBudget("1")).toBe(1);
    expect(validateBudget("300")).toBe(300);
    expect(validateBudget(" 10000 ")).toBe(10000);
    expect(validateBudget("1 000")).toBe(1000);
    expect(validateBudget("10\u00a0000")).toBe(10000);
    expect(validateBudget("300 ₽")).toBe(300);
  });

  it("rejects empty, non-numeric, zero, negative and too large input", () => {
    for (const raw of ["", "   ", "abc", "0", "-5", "10001", "12.5", "3e2"]) {
      expect(validateBudget(raw)).toBeNull();
    }
  });
});
