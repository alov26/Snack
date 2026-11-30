import { createFileRoute } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { BudgetForm } from "@/components/BudgetForm";
import { CatalogFilters } from "@/components/CatalogFilters";
import { OfferCard } from "@/components/OfferCard";
import { OfferGridSkeleton } from "@/components/Skeletons";
import { SortToggle } from "@/components/SortToggle";
import { EmptyState, ErrorState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useOffers } from "@/hooks/useOffers";
import { api, type SortOrder } from "@/lib/api";
import { validateBudget } from "@/lib/budget";
import { DEBOUNCE_MS, DEFAULT_BUDGET, MAX_BUDGET } from "@/lib/config";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";
import { allDemo } from "@/lib/catalog";
import {
  brandSlug,
  countActiveFilters,
  filterOffers,
  joinList,
  listBrands,
  splitList,
  toggleItem,
  type OfferFilters,
} from "@/lib/filters";
import { DEFAULT_SORT, parseCatalogSearch, type CatalogSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: parseCatalogSearch,
  head: () => ({
    meta: [
      { title: copy.meta.catalogTitle },
      { name: "description", content: copy.meta.catalogDescription },
      { property: "og:title", content: copy.meta.catalogTitle },
      { property: "og:description", content: copy.meta.catalogDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CatalogPage,
});

function CatalogPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const budget = search.budget ?? DEFAULT_BUDGET;
  const sort = search.sort ?? DEFAULT_SORT;

  const [input, setInput] = useState(String(budget));
  const typed = validateBudget(input);
  const isValid = typed !== null;
  const isSettled = typed === budget;

  const apply = useCallback(
    (nextBudget: number, nextSort: SortOrder) => {
      void navigate({
        to: ".",
        search: (prev) => ({ ...prev, budget: nextBudget, sort: nextSort }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  // Ввод применяется с задержкой, чтобы не слать запрос на каждый символ.
  useEffect(() => {
    if (typed === null || typed === budget) return;
    const timer = window.setTimeout(() => apply(typed, sort), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [typed, budget, sort, apply]);

  // Бюджет в адресе изменился (назад/вперёд, чип) — поле показывает его.
  useEffect(() => {
    setInput((current) => (validateBudget(current) === budget ? current : String(budget)));
  }, [budget]);

  const offers = useOffers({ maxPrice: budget, sort }, isValid && isSettled);
  // Пользователь правит сумму или грузится новая подборка: на экране прежний список.
  const isStale = isValid && (!isSettled || offers.isPlaceholderData);
  const isEmpty = !isStale && offers.isSuccess && offers.data.length === 0;
  // Самая дешёвая действующая акция — подсказка для пустой подборки.
  const cheapest = useOffers({ maxPrice: MAX_BUDGET, sort: "price_asc" }, isEmpty);
  const cheapestPrice = cheapest.data?.[0]?.price ?? null;

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void api.trackEvent("catalog_opened");
  }, []);

  const lastSearch = useRef<string | null>(null);
  const resultsCount = offers.isSuccess && !offers.isPlaceholderData ? offers.data.length : null;
  useEffect(() => {
    if (resultsCount === null || !isValid || !isSettled) return;
    const key = `${budget}|${sort}`;
    if (lastSearch.current === key) return;
    lastSearch.current = key;
    void api.trackEvent("search_completed", { budget, sort, results_count: resultsCount });
  }, [resultsCount, isValid, isSettled, budget, sort]);

  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const submit = () => {
    if (typed === null) return;
    const heading = resultsHeading.current;
    if (heading) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
    if (typed === budget) void offers.refetch();
    else apply(typed, sort);
  };

  const pick = (amount: number) => {
    setInput(String(amount));
    apply(amount, sort);
  };

  // Фильтры живут в адресе страницы и применяются на клиенте поверх выдачи по бюджету.
  const setFilters = useCallback(
    (patch: Partial<CatalogSearch>) => {
      void navigate({
        to: ".",
        search: (prev) => ({ ...prev, ...patch }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  const urlQuery = search.q ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);

  // Поиск попадает в адрес и в аналитику с задержкой после ввода.
  useEffect(() => {
    const next = queryInput.trim();
    if (next === urlQuery) return;
    const timer = window.setTimeout(() => {
      setFilters({ q: next.length > 0 ? next : undefined });
      void api.trackEvent("filter_applied", {
        type: "query",
        value: next,
        active: next.length > 0,
      });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [queryInput, urlQuery, setFilters]);

  // Поиск в адресе изменился (назад/вперёд, сброс) — поле показывает его.
  useEffect(() => {
    setQueryInput((current) => (current.trim() === urlQuery ? current : urlQuery));
  }, [urlQuery]);

  const brands = listBrands(offers.data ?? []);
  const brandSlugs = brands.map(brandSlug);
  // Сети из адреса, которых нет в выдаче, не учитываются.
  const knownBrands = (raw: string | undefined) =>
    offers.data ? splitList(raw).filter((slug) => brandSlugs.includes(slug)) : splitList(raw);

  const filters: OfferFilters = {
    query: queryInput,
    categories: splitList(search.cat),
    brands: knownBrands(search.brand),
    hiddenBrands: knownBrands(search.hide),
    soon: search.soon === 1,
  };
  const activeFilters = countActiveFilters(filters);
  const visibleOffers = filterOffers(offers.data ?? [], filters);

  const toggleFilter = (
    key: "cat" | "brand" | "hide",
    type: "category" | "brand" | "hide_brand",
    current: readonly string[],
    value: string,
  ) => {
    const next = toggleItem(current, value);
    setFilters({ [key]: joinList(next) });
    void api.trackEvent("filter_applied", { type, value, active: next.includes(value) });
  };

  const toggleSoon = () => {
    const active = !filters.soon;
    setFilters({ soon: active ? 1 : undefined });
    void api.trackEvent("filter_applied", { type: "soon", value: "soon", active });
  };

  const resetFilters = () => {
    setQueryInput("");
    setFilters({
      q: undefined,
      cat: undefined,
      brand: undefined,
      hide: undefined,
      soon: undefined,
    });
  };

  const back = { budget, sort };
  const largerChips = copy.catalog.emptyChips.filter((chip) => chip.value > budget);

  const hideDemoBadges = offers.data ? allDemo(offers.data) : false;

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-5 px-4 py-4 sm:py-6">
      <section className="sticker grid grid-cols-1 gap-x-8 gap-y-3 rounded-[20px] bg-yellow p-4 sm:gap-y-4 sm:px-6 sm:py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:items-center">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-[clamp(28px,3.5vw,44px)]">
            {typed !== null ? copy.catalog.title(typed) : copy.catalog.titleFallback}
          </h1>
          <p className="max-w-xl sm:text-lg">{copy.catalog.lead}</p>
        </div>

        <div className="min-w-0">
          <BudgetForm
            value={input}
            invalid={!isValid}
            onChange={setInput}
            onSubmit={submit}
            onPick={pick}
          />
        </div>

        <ol
          aria-label={copy.catalog.stepsTitle}
          className="hidden flex-nowrap gap-2 sm:flex lg:col-span-2"
        >
          {copy.catalog.steps.map((step, index) => (
            <li
              key={step}
              className="inline-flex items-center gap-1.5 rounded-full border-[2.5px] border-ink bg-card py-0.5 pr-3 pl-0.5 text-xs font-semibold whitespace-nowrap"
            >
              <span
                aria-hidden="true"
                className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink font-display text-[10px] font-bold text-paper"
              >
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </section>

      <CatalogFilters
        query={queryInput}
        onQueryChange={setQueryInput}
        categories={filters.categories}
        onToggleCategory={(value) => toggleFilter("cat", "category", filters.categories, value)}
        brands={brands}
        selectedBrands={filters.brands}
        hiddenBrands={filters.hiddenBrands}
        onToggleBrand={(value) => toggleFilter("brand", "brand", filters.brands, value)}
        onToggleHidden={(value) => toggleFilter("hide", "hide_brand", filters.hiddenBrands, value)}
        soon={filters.soon}
        onToggleSoon={toggleSoon}
        activeCount={activeFilters}
        onReset={resetFilters}
      />

      <section aria-labelledby="results-title" className="flex flex-col gap-4">
        {hideDemoBadges ? (
          <p className="inline-flex items-center gap-1.5 self-start rounded-full border-2 border-ink bg-card px-3 py-0.5 text-xs font-semibold">
            <GraduationCap {...iconProps} className="size-3.5 shrink-0" />
            {copy.catalog.demoBanner}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2
            id="results-title"
            ref={resultsHeading}
            tabIndex={-1}
            className="scroll-mt-4 font-display text-xl leading-snug font-bold"
          >
            {!isStale && offers.isSuccess
              ? copy.catalog.found(visibleOffers.length, budget)
              : copy.catalog.resultsTitle}
          </h2>
          <SortToggle value={sort} onChange={(next) => apply(budget, next)} />
        </div>

        <span role="status" className="sr-only">
          {isStale ? copy.catalog.loading : ""}
        </span>

        {offers.isError ? (
          <ErrorState title={copy.catalog.errorTitle} onRetry={() => void offers.refetch()} />
        ) : offers.data === undefined ? (
          <OfferGridSkeleton label={copy.catalog.loading} />
        ) : offers.data.length === 0 ? (
          <div className={cn("transition-opacity", isStale && "opacity-50")}>
            {cheapestPrice !== null ? (
              <EmptyState
                title={copy.catalog.emptyTitle}
                hint={copy.catalog.cheapest(cheapestPrice)}
              >
                <Button variant="outline" onClick={() => pick(cheapestPrice)}>
                  {copy.catalog.showUpTo(cheapestPrice)}
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title={copy.catalog.emptyTitle} hint={copy.catalog.emptyHint}>
                {cheapest.isFetching
                  ? null
                  : largerChips.map((chip) => (
                      <Button
                        key={chip.value}
                        variant="outline"
                        aria-label={chip.ariaLabel}
                        onClick={() => pick(chip.value)}
                      >
                        {chip.label}
                      </Button>
                    ))}
              </EmptyState>
            )}
          </div>
        ) : visibleOffers.length === 0 ? (
          <div className={cn("transition-opacity", isStale && "opacity-50")}>
            <EmptyState title={copy.filters.emptyTitle} hint={copy.filters.emptyHint}>
              <Button variant="outline" onClick={resetFilters}>
                {copy.filters.reset}
              </Button>
            </EmptyState>
          </div>
        ) : (
          <ul
            aria-busy={isStale}
            className={cn(
              "grid grid-cols-1 gap-5 pt-[18px] transition-opacity sm:grid-cols-2 lg:grid-cols-3",
              isStale && "opacity-50",
            )}
          >
            {visibleOffers.map((offer, index) => (
              <li key={offer.id}>
                <OfferCard
                  offer={offer}
                  index={index}
                  from="catalog"
                  back={back}
                  hideDemoBadge={hideDemoBadges}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
