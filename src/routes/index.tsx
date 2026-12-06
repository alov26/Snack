import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BudgetForm } from "@/components/BudgetForm";
import { CatalogFilters } from "@/components/CatalogFilters";
import { MetroPicker } from "@/components/MetroPicker";
import { OfferCard } from "@/components/OfferCard";
import { OfferGridSkeleton } from "@/components/Skeletons";
import { SortToggle } from "@/components/SortToggle";
import { EmptyState, ErrorState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useMetroCatalog } from "@/hooks/useMetroCatalog";
import { useCheapestOfferPrice, useOffers } from "@/hooks/useOffers";
import { useVkusnoMenuPeriod } from "@/hooks/useVkusnoMenuPeriod";
import {
  api,
  type AnalyticsFilter,
  type EventParams,
  type MetroStation,
  type Offer,
  type SortOrder,
} from "@/lib/api";
import { validateBudget } from "@/lib/budget";
import { buildCatalogCards } from "@/lib/catalog";
import {
  DEBOUNCE_MS,
  DEFAULT_BUDGET,
  EXPANDED_METRO_RADIUS_METERS,
  getOffersDataMode,
} from "@/lib/config";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";
import {
  brandSlug,
  countActiveFilters,
  filterOffers,
  joinList,
  listBrands,
  splitList,
  toggleBrandFilter,
  toggleItem,
  type OfferFilters,
} from "@/lib/filters";
import { formatDistance } from "@/lib/format";
import { findMetroStation, getStationOfferDistances } from "@/lib/metro";
import { DEFAULT_SORT, parseCatalogSearch, type CatalogSearch } from "@/lib/search";
import { cn } from "@/lib/utils";
import { isOfferInVkusnoMenu, VKUSNO_BRAND_ID } from "@/lib/vkusnoMenu";

const CARDS_PER_BATCH = 48;

function describeActiveFilters(filters: OfferFilters): AnalyticsFilter[] {
  return [
    ...filters.categories.map((value) => ({ type: "category", value })),
    ...filters.brands.map((value) => ({ type: "brand", value })),
    ...filters.hiddenBrands.map((value) => ({ type: "hide_brand", value })),
    ...(filters.soon ? [{ type: "soon", value: "soon" }] : []),
    ...(filters.query.trim() ? [{ type: "query", active: true }] : []),
    ...(filters.metro ? [{ type: "metro", value: filters.metro.id }] : []),
  ];
}

function trackFilterApplied({
  offers,
  filters,
  searchId,
  type,
  value,
  active,
}: {
  offers: readonly Offer[];
  filters: OfferFilters;
  searchId: string;
  type: EventParams["filter_applied"]["type"];
  value?: string | undefined;
  active: boolean;
}) {
  const activeFilters = describeActiveFilters(filters);
  void api.trackEvent("filter_applied", {
    type,
    ...(type !== "query" && value !== undefined ? { value } : {}),
    active,
    ...(type === "query" ? { query_present: active } : {}),
    search_id: searchId,
    results_count_after: buildCatalogCards(filterOffers(offers, filters)).length,
    active_filter_count: countActiveFilters(filters),
    active_filters: activeFilters,
    data_mode: getOffersDataMode(offers),
  });
}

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
  const metroCatalog = useMetroCatalog();
  const metroData = metroCatalog.data;
  const station = findMetroStation(metroData, search.metro);
  const metroWide = search.metroWide === 1;
  const hasMetro = Boolean(api.getMetroCatalog);
  const waitingForStation = hasMetro && Boolean(search.metro) && metroCatalog.isPending;
  const stationLoadFailed = hasMetro && Boolean(search.metro) && metroCatalog.isError;
  const metroFilter = useMemo(
    () =>
      station && metroData
        ? { id: station.id, distances: getStationOfferDistances(metroData, station.id, metroWide) }
        : undefined,
    [station, metroData, metroWide],
  );

  const [input, setInput] = useState(String(budget));
  const typed = validateBudget(input);
  const isValid = typed !== null;
  const isSettled = typed === budget;

  const apply = useCallback(
    (nextBudget: number, nextSort: SortOrder) => {
      void navigate({
        to: ".",
        search: (prev) => ({
          ...prev,
          budget: nextBudget,
          sort: nextSort,
          sid: window.crypto.randomUUID(),
        }),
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
  const menuPeriod = useVkusnoMenuPeriod();
  const availableOffers = useMemo(
    () => (offers.data ?? []).filter((offer) => isOfferInVkusnoMenu(offer, menuPeriod)),
    [offers.data, menuPeriod],
  );
  const budgetResultsCount = useMemo(
    () => buildCatalogCards(availableOffers).length,
    [availableOffers],
  );
  // Пользователь правит сумму или грузится новая подборка: на экране прежний список.
  const isStale = isValid && (!isSettled || offers.isPlaceholderData);
  const isEmpty = !isStale && offers.isSuccess && availableOffers.length === 0;
  // Самая дешёвая действующая акция — подсказка для пустой подборки.
  const cheapest = useCheapestOfferPrice(menuPeriod, isEmpty);
  const cheapestPrice = cheapest.data ?? null;

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (window.sessionStorage.getItem("perekus.catalog_opened") === "true") return;
    window.sessionStorage.setItem("perekus.catalog_opened", "true");
    void api.trackEvent("catalog_opened", { page: "catalog" });
  }, []);

  useEffect(() => {
    if (search.sid) return;
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, sid: window.crypto.randomUUID() }),
      replace: true,
    });
  }, [search.sid, navigate]);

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
      const searchId = window.crypto.randomUUID();
      void navigate({
        to: ".",
        search: (prev) => ({ ...prev, ...patch, sid: searchId }),
        replace: true,
        resetScroll: false,
      });
      return searchId;
    },
    [navigate],
  );

  const urlQuery = search.q ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);

  // Поиск в адресе изменился (назад/вперёд, сброс) — поле показывает его.
  useEffect(() => {
    setQueryInput((current) => (current.trim() === urlQuery ? current : urlQuery));
  }, [urlQuery]);

  const brands = useMemo(() => listBrands(offers.data ?? []), [offers.data]);
  const offersLoaded = offers.data !== undefined;
  const filters = useMemo<OfferFilters>(() => {
    const brandSlugs = brands.map(brandSlug);
    // Сети из адреса, которых нет в выдаче, не учитываются.
    const knownBrands = (raw: string | undefined) =>
      offersLoaded ? splitList(raw).filter((slug) => brandSlugs.includes(slug)) : splitList(raw);
    return {
      query: urlQuery,
      categories: splitList(search.cat),
      brands: knownBrands(search.brand),
      hiddenBrands: knownBrands(search.hide),
      soon: search.soon === 1,
      metro: metroFilter,
    };
  }, [
    brands,
    metroFilter,
    offersLoaded,
    search.brand,
    search.cat,
    search.hide,
    search.soon,
    urlQuery,
  ]);
  const showMenuPeriod = brands.some(
    (brand) =>
      brand.id === VKUSNO_BRAND_ID &&
      filters.brands.includes(brandSlug(brand)) &&
      !filters.hiddenBrands.includes(brandSlug(brand)),
  );
  const activeFilters = countActiveFilters(filters);
  const visibleOffers = useMemo(
    () => buildCatalogCards(filterOffers(availableOffers, filters), filters.metro?.distances),
    [availableOffers, filters],
  );
  const resultsKey = `${search.sid ?? ""}:${menuPeriod}`;
  const [expandedResults, setExpandedResults] = useState<{ key: string; limit: number }>();
  const cardLimit = expandedResults?.key === resultsKey ? expandedResults.limit : CARDS_PER_BATCH;
  const activeFilterDetails = useMemo(() => describeActiveFilters(filters), [filters]);
  const dataMode = getOffersDataMode(availableOffers);

  // Текст запроса хранится только локально; в URL и событие попадает после паузы 500 мс.
  useEffect(() => {
    const next = queryInput.trim();
    if (next === urlQuery) return;
    const timer = window.setTimeout(() => {
      const searchId = setFilters({ q: next.length > 0 ? next : undefined });
      const nextFilters = { ...filters, query: next };
      trackFilterApplied({
        offers: availableOffers,
        filters: nextFilters,
        searchId,
        type: "query",
        active: next.length > 0,
      });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [queryInput, urlQuery, setFilters, availableOffers, filters]);

  const lastSearch = useRef<string | null>(null);
  const resultsReady =
    offers.isSuccess &&
    !offers.isPlaceholderData &&
    isValid &&
    isSettled &&
    Boolean(search.sid) &&
    !waitingForStation &&
    !stationLoadFailed;
  useEffect(() => {
    if (!resultsReady || !search.sid || !offers.data) return;
    const completedKey = `perekus.search_completed.${search.sid}`;
    if (lastSearch.current === search.sid || window.sessionStorage.getItem(completedKey) === "true")
      return;
    lastSearch.current = search.sid;
    window.sessionStorage.setItem(completedKey, "true");
    void api.trackEvent("search_completed", {
      search_id: search.sid,
      budget,
      sort,
      budget_results_count: budgetResultsCount,
      results_count: visibleOffers.length,
      active_filter_count: activeFilters,
      active_filters: activeFilterDetails,
      query_present: Boolean(filters.query.trim()),
      data_mode: dataMode,
    });
  }, [
    resultsReady,
    search.sid,
    offers.data,
    budgetResultsCount,
    budget,
    sort,
    visibleOffers.length,
    activeFilters,
    activeFilterDetails,
    filters.query,
    dataMode,
  ]);

  const toggleFilter = (
    key: "cat" | "brand" | "hide",
    type: "category" | "brand" | "hide_brand",
    current: readonly string[],
    value: string,
  ) => {
    const nextFilters =
      key === "cat"
        ? { ...filters, categories: toggleItem(current, value) }
        : {
            ...filters,
            ...toggleBrandFilter(filters, key === "brand" ? "brands" : "hiddenBrands", value),
          };
    const searchId = setFilters(
      key === "cat"
        ? { cat: joinList(nextFilters.categories) }
        : { brand: joinList(nextFilters.brands), hide: joinList(nextFilters.hiddenBrands) },
    );
    trackFilterApplied({
      offers: availableOffers,
      filters: nextFilters,
      searchId,
      type,
      value,
      active: !current.includes(value),
    });
  };

  const toggleSoon = () => {
    const active = !filters.soon;
    const searchId = setFilters({ soon: active ? 1 : undefined });
    trackFilterApplied({
      offers: availableOffers,
      filters: { ...filters, soon: active },
      searchId,
      type: "soon",
      value: "soon",
      active,
    });
  };

  const selectStation = (next: MetroStation | undefined, expanded = false) => {
    const value = next ? `m-${next.id}` : undefined;
    const wide = next && expanded ? 1 : undefined;
    if (search.metro === value && search.metroWide === wide) return;

    const searchId = setFilters({ metro: value, metroWide: wide });
    trackFilterApplied({
      offers: availableOffers,
      filters: {
        ...filters,
        metro:
          next && metroData
            ? { id: next.id, distances: getStationOfferDistances(metroData, next.id, expanded) }
            : undefined,
      },
      searchId,
      type: "metro",
      value: next?.id ?? station?.id,
      active: Boolean(next),
    });
  };

  const resetFilters = () => {
    if (activeFilters === 0) return;
    const clearedFilterCount = activeFilters;
    setQueryInput("");
    const searchId = setFilters({
      q: undefined,
      cat: undefined,
      brand: undefined,
      hide: undefined,
      soon: undefined,
      metro: undefined,
      metroWide: undefined,
    });
    void api.trackEvent("filters_cleared", {
      search_id: searchId,
      cleared_filter_count: clearedFilterCount,
      results_count_after: budgetResultsCount,
      active_filter_count: 0,
      data_mode: dataMode,
    });
  };

  const back = { budget, sort, metro: search.metro, metroWide: search.metroWide };
  const expandedRadius = formatDistance(EXPANDED_METRO_RADIUS_METERS);
  const largerChips = copy.catalog.emptyChips.filter((chip) => chip.value > budget);

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-5 px-4 py-4 sm:py-6">
      <section
        className={cn(
          "sticker grid grid-cols-1 gap-x-8 gap-y-3 rounded-[20px] bg-yellow p-4 sm:gap-y-4 sm:px-6 sm:py-5 lg:items-center",
          hasMetro
            ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)]"
            : "lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]",
        )}
      >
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
            metro={
              hasMetro ? (
                <MetroPicker
                  stations={metroData?.stations ?? []}
                  selected={station}
                  loading={metroCatalog.isPending}
                  failed={metroCatalog.isError}
                  onSelect={selectStation}
                  onRetry={() => void metroCatalog.refetch()}
                />
              ) : undefined
            }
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
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2
            id="results-title"
            ref={resultsHeading}
            tabIndex={-1}
            className="scroll-mt-4 font-display text-xl leading-snug font-bold"
          >
            {!isStale && offers.isSuccess && !waitingForStation && !stationLoadFailed
              ? copy.catalog.found(visibleOffers.length, budget)
              : copy.catalog.resultsTitle}
          </h2>
          <SortToggle value={sort} onChange={(next) => apply(budget, next)} />
        </div>
        {showMenuPeriod ? (
          <p role="status" className="-mt-2 text-sm font-medium text-muted-foreground">
            {copy.catalog.vkusnoMenu[menuPeriod]}
          </p>
        ) : null}
        {station && metroData ? (
          <div className="-mt-2 flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-64 text-sm font-medium text-muted-foreground">
              {metroWide
                ? copy.metro.expanded(expandedRadius)
                : copy.metro.radius(
                    formatDistance(metroData.rules.radiusMetersInclusive),
                    formatDistance(metroData.rules.nearestLimitMetersExclusive),
                  )}
            </p>
            <Button
              type="button"
              variant={metroWide ? "mint" : "outline"}
              size="sm"
              aria-pressed={metroWide}
              onClick={() => selectStation(station, !metroWide)}
            >
              {copy.metro.expand(expandedRadius)}
            </Button>
          </div>
        ) : null}

        <span role="status" className="sr-only">
          {isStale ? copy.catalog.loading : ""}
        </span>

        {offers.isError ? (
          <ErrorState title={copy.catalog.errorTitle} onRetry={() => void offers.refetch()} />
        ) : stationLoadFailed ? (
          <ErrorState title={copy.metro.error} onRetry={() => void metroCatalog.refetch()} />
        ) : offers.data === undefined || waitingForStation ? (
          <OfferGridSkeleton label={copy.catalog.loading} />
        ) : availableOffers.length === 0 ? (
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
            <EmptyState
              title={station ? copy.metro.emptyTitle : copy.filters.emptyTitle}
              hint={station ? copy.metro.emptyHint : copy.filters.emptyHint}
            >
              <Button
                variant="outline"
                onClick={station ? () => selectStation(undefined) : resetFilters}
              >
                {station ? copy.metro.any : copy.filters.reset}
              </Button>
            </EmptyState>
          </div>
        ) : (
          <>
            <ul
              aria-busy={isStale}
              className={cn(
                "grid grid-cols-1 gap-5 pt-[18px] transition-opacity sm:grid-cols-2 lg:grid-cols-3",
                isStale && "opacity-50",
              )}
            >
              {visibleOffers
                .slice(0, cardLimit)
                .map(({ offer, combo, addressCount, distanceMeters }, index) => (
                  <li key={offer.id}>
                    <OfferCard
                      offer={offer}
                      index={index}
                      from="catalog"
                      back={back}
                      hideDemoBadge
                      combo={combo}
                      addressCount={addressCount}
                      metroDistance={distanceMeters}
                    />
                  </li>
                ))}
            </ul>
            {visibleOffers.length > cardLimit && !isStale ? (
              <Button
                type="button"
                variant="outline"
                className="self-center"
                onClick={() =>
                  setExpandedResults({ key: resultsKey, limit: cardLimit + CARDS_PER_BATCH })
                }
              >
                {copy.catalog.showMore}
              </Button>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
