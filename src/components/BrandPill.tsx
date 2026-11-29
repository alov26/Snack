import type { Brand } from "@/lib/api";
import { brandColor } from "@/lib/brandColor";

export function BrandPill({ brand }: { brand: Brand }) {
  return (
    <span
      className="inline-flex items-center rounded-full border-2 border-ink px-3 py-0.5 text-sm font-semibold text-ink"
      style={{ backgroundColor: brandColor(brand) }}
    >
      {brand.name}
    </span>
  );
}
