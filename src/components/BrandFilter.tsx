import { Check, ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Brand } from "@/lib/api";
import { copy } from "@/lib/copy";
import { brandSlug } from "@/lib/filters";
import { iconProps } from "@/lib/icons";

interface BrandFilterProps {
  brands: readonly Brand[];
  selected: readonly string[];
  onToggle: (slug: string) => void;
}

/** Выпадающий фильтр по сетям рядом с сортировкой; внутри группы «ИЛИ». */
export function BrandFilter({ brands, selected, onToggle }: BrandFilterProps) {
  if (brands.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant={selected.length > 0 ? "mint" : "outline"} size="sm">
          {copy.filters.brandsButton(selected.length)}
          <ChevronDown {...iconProps} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="sticker w-64 rounded-2xl bg-card p-2">
        <ul role="group" aria-label={copy.filters.brandsLabel} className="flex flex-col gap-1">
          {brands.map((brand) => {
            const slug = brandSlug(brand);
            const on = selected.includes(slug);
            return (
              <li key={brand.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggle(slug)}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-left font-semibold hover:bg-paper"
                >
                  {brand.name}
                  {on ? <Check {...iconProps} className="size-5 shrink-0" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
