import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { Brand } from "@/lib/api";
import { copy } from "@/lib/copy";
import { brandSlug, CATEGORIES } from "@/lib/filters";
import { iconProps } from "@/lib/icons";
import { MAX_QUERY_LENGTH } from "@/lib/search";
import { cn } from "@/lib/utils";

interface CatalogFiltersProps {
  query: string;
  onQueryChange: (value: string) => void;
  categories: readonly string[];
  onToggleCategory: (category: string) => void;
  /** Сети из текущей выдачи. */
  brands: readonly Brand[];
  selectedBrands: readonly string[];
  hiddenBrands: readonly string[];
  onToggleBrand: (slug: string) => void;
  onToggleHidden: (slug: string) => void;
  soon: boolean;
  onToggleSoon: () => void;
  /** Все активные фильтры, включая станцию метро (для счётчика). */
  activeCount: number;
  /** Сколько из них сбрасывает кнопка «Сбросить»: станция метро не входит. */
  resettableCount: number;
  stationKept: boolean;
  onReset: () => void;
}

const PANEL_ID = "filters-panel";
const SEARCH_ID = "filters-search";
// Подписи групп видны на телефоне; на десктопе блок укладывается в один-два ряда без них.
const GROUP_LABEL = "text-sm font-semibold sm:sr-only";
const ROW = "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4";

export function CatalogFilters({
  query,
  onQueryChange,
  categories,
  onToggleCategory,
  brands,
  selectedBrands,
  hiddenBrands,
  onToggleBrand,
  onToggleHidden,
  soon,
  onToggleSoon,
  activeCount,
  resettableCount,
  stationKept,
  onReset,
}: CatalogFiltersProps) {
  // На телефоне блок свёрнут за кнопкой; на десктопе раскрыт всегда.
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="filters-title" className="flex flex-col gap-3">
      <h2 id="filters-title" className="sr-only">
        {copy.filters.title}
      </h2>
      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => setOpen((current) => !current)}
        className="w-full justify-between sm:hidden"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal {...iconProps} />
          {copy.filters.toggle(activeCount)}
        </span>
        <ChevronDown {...iconProps} className={cn(open && "rotate-180")} />
      </Button>

      <div
        id={PANEL_ID}
        className={cn(
          "sticker flex-col gap-3 rounded-[20px] bg-card p-4 sm:flex sm:px-5",
          open ? "flex" : "hidden",
        )}
      >
        <div className={ROW}>
          <div className="relative min-w-0 sm:w-72">
            <label htmlFor={SEARCH_ID} className="sr-only">
              {copy.filters.searchLabel}
            </label>
            <Search
              {...iconProps}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2"
            />
            <input
              id={SEARCH_ID}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={MAX_QUERY_LENGTH}
              value={query}
              placeholder={copy.filters.searchLabel}
              onChange={(event) => onQueryChange(event.target.value)}
              className={cn(
                "h-11 w-full rounded-full border-[2.5px] border-ink bg-card pl-11 text-sm text-ink placeholder:text-muted-foreground",
                query.length > 0 ? "pr-11" : "pr-3",
              )}
            />
            {query.length > 0 ? (
              <button
                type="button"
                aria-label={copy.filters.searchClear}
                onClick={() => onQueryChange("")}
                className="absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-full"
              >
                <X {...iconProps} className="size-5" />
              </button>
            ) : null}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={soon}
            onClick={onToggleSoon}
            className="self-start sm:self-auto"
          >
            {copy.filters.soon}
          </Button>

          {brands.length > 0 ? (
            <div role="group" aria-labelledby="filters-brands" className="flex flex-col gap-1.5">
              <p id="filters-brands" className={GROUP_LABEL}>
                {copy.filters.brandsLabel}
              </p>
              <ul className="flex flex-wrap gap-y-2">
                {brands.map((brand) => {
                  const slug = brandSlug(brand);
                  const hidden = hiddenBrands.includes(slug);
                  return (
                    <li key={brand.id} className="inline-flex items-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-pressed={selectedBrands.includes(slug)}
                        onClick={() => onToggleBrand(slug)}
                        className={cn(
                          hidden &&
                            "!border-muted-foreground bg-paper text-muted-foreground line-through !shadow-none",
                        )}
                      >
                        {brand.name}
                      </Button>
                      <button
                        type="button"
                        aria-label={copy.filters.hideBrand(brand.name)}
                        aria-pressed={hidden}
                        onClick={() => onToggleHidden(slug)}
                        className="group flex size-11 cursor-pointer items-center justify-center rounded-full"
                      >
                        <span className="flex size-7 items-center justify-center rounded-full border-2 border-ink bg-card text-ink group-aria-pressed:bg-ink group-aria-pressed:text-paper">
                          <X {...iconProps} className="size-3.5" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>

        <div className={ROW}>
          <div role="group" aria-labelledby="filters-categories" className="flex flex-col gap-1.5">
            <p id="filters-categories" className={GROUP_LABEL}>
              {copy.filters.categoriesLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((category) => (
                <Button
                  key={category}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={categories.includes(category)}
                  onClick={() => onToggleCategory(category)}
                >
                  {copy.filters.categories[category]}
                </Button>
              ))}
            </div>
          </div>
          {resettableCount > 0 ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="self-start px-0 sm:self-auto"
              onClick={onReset}
            >
              {stationKept ? copy.filters.resetKeepStation : copy.filters.reset}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
