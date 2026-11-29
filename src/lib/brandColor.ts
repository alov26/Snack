import type { Brand } from "./api";

const BRAND_PALETTE = [
  "var(--pink)",
  "var(--mint)",
  "var(--lilac)",
  "var(--orange)",
  "var(--sky)",
] as const;

/** Цвет сети: brand.color, если backend его задал, иначе стабильный цвет из палитры. */
export function brandColor(brand: Brand): string {
  if (brand.color) return brand.color;
  let sum = 0;
  for (const char of brand.id) sum += char.charCodeAt(0);
  return BRAND_PALETTE[sum % BRAND_PALETTE.length] ?? BRAND_PALETTE[0];
}
