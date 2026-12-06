import type { Brand } from "./api";

const BRAND_PALETTE = [
  "var(--pink)",
  "var(--mint)",
  "var(--lilac)",
  "var(--orange)",
  "var(--sky)",
] as const;

/** Закреплённые цвета настоящих сетей: у каждой свой, чтобы соседние карточки не сливались. */
const BRAND_COLORS: Record<string, string> = {
  "brand-vkusno-i-tochka": "var(--mint)",
  "brand-burger-king": "var(--orange)",
  "brand-rostics": "var(--pink)",
  "brand-dodo-pizza": "var(--lilac)",
  "brand-sushi-wok": "var(--sky)",
};

/** Цвет сети: brand.color из backend, затем закреплённый цвет, иначе стабильный цвет из палитры. */
export function brandColor(brand: Brand): string {
  if (brand.color) return brand.color;
  const fixed = BRAND_COLORS[brand.id];
  if (fixed) return fixed;
  let sum = 0;
  for (const char of brand.id) sum += char.charCodeAt(0);
  return BRAND_PALETTE[sum % BRAND_PALETTE.length] ?? BRAND_PALETTE[0];
}
