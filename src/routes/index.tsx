import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BudgetForm } from "@/components/BudgetForm";
import { ActiveFilters } from "@/components/ActiveFilters";
import { BrandFilter } from "@/components/BrandFilter";
import { WantPicker } from "@/components/WantPicker";
import { MetroPicker } from "@/components/MetroPicker";
import { OfferCard } from "@/components/OfferCard";
import { OfferGridSkeleton } from "@/components/Skeletons";
import { SortToggle } from "@/components/SortToggle";
import { EmptyState, ErrorState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useMetroCatalog } from "@/hooks/useMetroCatalog";
import {
  catalogBudgetOffersOptions,
  useCatalogBrands,
  useCheapestOfferPrice,
  useCatalogPages,
  useOffers,
} from "@/hooks/useOffers";
import { useVkusnoMenuPeriod } from "@/hooks/useVkusnoMenuPeriod";
import {
  api,
  type AnalyticsFilter,
  type EventParams,
  type MetroStation,
  type SortOrder,
} from "@/lib/api";
import { validateBudget } from "@/lib/budget";
import { buildCatalogCards, getCatalogBudgetStats } from "@/lib/catalog";
import {
  DEBOUNCE_MS,
  DEFAULT_BUDGET,
  EXPANDED_METRO_RADIUS_METERS,
  getOffersDataMode,
  USE_PREPARED_CATALOG,
} from "@/lib/config";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";
import {
  brandSlug,
  countActiveFilters,
  filterOffers,
  joinList,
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
const pendingSearchEvents = new Set<string>();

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

type FilterChange =
  | { cleared: number }
  | {
      type: EventParams["filter_applied"]["type"];
      value?: string | undefined;
      active: boolean;
    };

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
  const mergePrices = !search.metro;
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

  const menuPeriod = useVkusnoMenuPeriod();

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
    if (typed !== budget || usingPagedCatalog) apply(typed, sort);
    else if (!waitingForStation && !stationLoadFailed && !waitingForBrands && !brandLoadFailed) {
      void offers.refetch();
    }
  };

  const pick = (amount: number) => {
    setInput(String(amount));
    apply(amount, sort);
  };

  const pendingFilter = useRef<{ searchId: string; change: FilterChange } | null>(null);
  const setFilters = useCallback(
    (patch: Partial<CatalogSearch>, change: FilterChange) => {
      const searchId = window.crypto.randomUUID();
      pendingFilter.current = { searchId, change };
      void navigate({
        to: ".",
        search: (prev) => ({ ...prev, ...patch, sid: searchId }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  const urlQuery = search.q ?? "";
  const [queryInput, setQueryInput] = useState(urlQuery);

  // Поиск в адресе изменился (назад/вперёд, сброс) — поле показывает его.
  useEffect(() => {
    setQueryInput((current) => (current.trim() === urlQuery ? current : urlQuery));
  }, [urlQuery]);

  const catalogBrands = useCatalogBrands(budget, isValid && isSettled);
  const brands = catalogBrands.data;
  const needsBrandIds = Boolean(search.brand || search.hide);
  const waitingForBrands = needsBrandIds && catalogBrands.isPending;
  const brandLoadFailed = needsBrandIds && catalogBrands.isError;
  const filters = useMemo<OfferFilters>(() => {
    const brandSlugs = brands?.map(brandSlug);
    // Сети из адреса, которых нет в выдаче по бюджету, не учитываются.
    const knownBrands = (raw: string | undefined) =>
      splitList(raw).filter((slug) => brandSlugs?.includes(slug) ?? true);
    return {
      query: urlQuery,
      categories: splitList(search.cat),
      brands: knownBrands(search.brand),
      hiddenBrands: knownBrands(search.hide),
      soon: search.soon === 1,
      metro: metroFilter,
    };
  }, [brands, metroFilter, search.brand, search.cat, search.hide, search.soon, urlQuery]);
  const brandIds = brands
    ?.filter((brand) => filters.brands.includes(brandSlug(brand)))
    .map(({ id }) => id);
  const hiddenBrandIds = brands
    ?.filter((brand) => filters.hiddenBrands.includes(brandSlug(brand)))
    .map(({ id }) => id);
  const hasServerFilters = Boolean(station || brandIds?.length || hiddenBrandIds?.length);
  const waitingForFilters = waitingForStation || waitingForBrands;
  const filterLoadFailed = stationLoadFailed || brandLoadFailed;
  const resultsKey = `${search.sid ?? ""}:${menuPeriod}`;
  const [expandedResults, setExpandedResults] = useState<{ key: string; limit: number }>();
  const cardLimit = expandedResults?.key === resultsKey ? expandedResults.limit : CARDS_PER_BATCH;
  const canLoadOffers = isValid && isSettled && !waitingForFilters && !filterLoadFailed;
  const wantsPreparedCatalog = USE_PREPARED_CATALOG && menuPeriod === "regular";
  const wantsPagedCatalog = Boolean(
    api.listCatalogPage && !search.metro && (wantsPreparedCatalog || sort === "price_asc"),
  );
  const catalogPages = useCatalogPages(
    {
      maxPrice: budget,
      pageSize: CARDS_PER_BATCH,
      menuPeriod,
      filters,
      brandIds,
      hiddenBrandIds,
      ...(wantsPreparedCatalog ? { sort } : {}),
    },
    search.sid,
    canLoadOffers && wantsPagedCatalog,
  );
  const loadedPage = catalogPages.data?.pages[0];
  const usingPagedCatalog =
    wantsPagedCatalog && (!catalogPages.isError || loadedPage !== undefined);
  const prepared = usingPagedCatalog ? loadedPage?.prepared : undefined;
  const offers = useOffers(
    {
      maxPrice: budget,
      sort,
      brandIds,
      hiddenBrandIds,
      metro: station ? { stationId: station.id, expanded: metroWide } : undefined,
    },
    canLoadOffers && !usingPagedCatalog,
  );
  const catalogOffers = useMemo(
    () =>
      usingPagedCatalog
        ? loadedPage && [...loadedPage.offers, ...loadedPage.additionalOffers]
        : offers.data,
    [usingPagedCatalog, loadedPage, offers.data],
  );
  const partialResults =
    usingPagedCatalog && loadedPage !== undefined && loadedPage.priceCeiling < budget;
  const cardsToShow = usingPagedCatalog ? (loadedPage?.shownCount ?? CARDS_PER_BATCH) : cardLimit;
  const availableOffers = useMemo(
    () => (catalogOffers ?? []).filter((offer) => isOfferInVkusnoMenu(offer, menuPeriod)),
    [catalogOffers, menuPeriod],
  );
  const isStale =
    isValid &&
    (!isSettled || (!usingPagedCatalog && offers.isPlaceholderData) || waitingForFilters);
  const resultsReady =
    (usingPagedCatalog ? loadedPage !== undefined : offers.isSuccess) &&
    !isStale &&
    isValid &&
    !filterLoadFailed;
  const queryClient = useQueryClient();
  const unfilteredCount = useMemo(
    () =>
      hasServerFilters || partialResults
        ? undefined
        : buildCatalogCards(availableOffers, undefined, mergePrices).length,
    [availableOffers, hasServerFilters, partialResults, mergePrices],
  );

  const showMenuPeriod = brands?.some(
    (brand) =>
      brand.id === VKUSNO_BRAND_ID &&
      filters.brands.includes(brandSlug(brand)) &&
      !filters.hiddenBrands.includes(brandSlug(brand)),
  );
  const activeFilters = countActiveFilters(filters);
  const hasStation = Boolean(filters.metro);
  const resettableFilters = activeFilters - (hasStation ? 1 : 0);
  const visibleOffers = useMemo(
    () =>
      prepared?.cards ??
      buildCatalogCards(
        filterOffers(availableOffers, filters),
        filters.metro?.distances,
        mergePrices,
      ),
    [availableOffers, filters, mergePrices, prepared],
  );
  const checkEmptyBudget =
    !prepared && resultsReady && hasServerFilters && visibleOffers.length === 0;
  const emptyBudgetCount = useQuery({
    ...catalogBudgetOffersOptions(queryClient, budget),
    enabled: checkEmptyBudget,
    select: (rows) =>
      checkEmptyBudget ? getCatalogBudgetStats(rows, menuPeriod, mergePrices).count : undefined,
  });
  const budgetResultsCount =
    prepared?.budgetCount ?? (hasServerFilters ? emptyBudgetCount.data : unfilteredCount);
  const isEmpty = resultsReady && budgetResultsCount === 0;
  const cheapest = useCheapestOfferPrice(menuPeriod, isEmpty);
  const cheapestPrice = cheapest.data ?? null;
  const activeFilterDetails = useMemo(() => describeActiveFilters(filters), [filters]);
  const visibleDataMode = getOffersDataMode(availableOffers);

  // Текст запроса хранится только локально; в URL и событие попадает после паузы 500 мс.
  useEffect(() => {
    const next = queryInput.trim();
    if (next === urlQuery) return;
    const timer = window.setTimeout(
      () =>
        setFilters(
          { q: next.length > 0 ? next : undefined },
          { type: "query", active: next.length > 0 },
        ),
      DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [queryInput, urlQuery, setFilters]);

  useEffect(() => {
    const searchId = search.sid;
    if (!resultsReady || !searchId || pendingSearchEvents.has(searchId)) return;
    const completedKey = `perekus.search_completed.${searchId}`;
    if (window.sessionStorage.getItem(completedKey) === "true") return;
    pendingSearchEvents.add(searchId);

    const pending = pendingFilter.current;
    const change = pending?.searchId === searchId ? pending.change : undefined;
    const getCounts = async () => {
      if (prepared) {
        return {
          budgetCount: prepared.budgetCount,
          resultsCount: prepared.resultsCount,
          dataMode: visibleDataMode,
        };
      }
      if (!hasServerFilters && !partialResults) {
        return {
          budgetCount: unfilteredCount ?? visibleOffers.length,
          resultsCount: visibleOffers.length,
          dataMode: visibleDataMode,
        };
      }

      const prefix = partialResults && !hasServerFilters ? loadedPage : undefined;
      const rows = await queryClient.fetchQuery(
        catalogBudgetOffersOptions(queryClient, budget, prefix),
      );
      const { count, dataMode } = getCatalogBudgetStats(rows, menuPeriod, mergePrices);
      const resultsCount = partialResults
        ? activeFilters > 0
          ? getCatalogBudgetStats(filterOffers(rows, filters), menuPeriod, mergePrices).count
          : count
        : visibleOffers.length;
      return { budgetCount: count, resultsCount, dataMode };
    };
    const counts = getCounts()
      .then((stats) => {
        window.sessionStorage.setItem(completedKey, "true");
        if (pendingFilter.current?.searchId === searchId) pendingFilter.current = null;
        return stats;
      })
      .finally(() => pendingSearchEvents.delete(searchId));

    if (change && "cleared" in change) {
      void api.trackEvent(
        "filters_cleared",
        counts.then(({ resultsCount, dataMode }) => ({
          search_id: searchId,
          cleared_filter_count: change.cleared,
          results_count_after: resultsCount,
          active_filter_count: 0 as const,
          data_mode: dataMode,
        })),
      );
    } else if (change) {
      void api.trackEvent(
        "filter_applied",
        counts.then(({ resultsCount, dataMode }) => ({
          type: change.type,
          ...(change.value !== undefined ? { value: change.value } : {}),
          active: change.active,
          ...(change.type === "query" ? { query_present: change.active } : {}),
          search_id: searchId,
          results_count_after: resultsCount,
          active_filter_count: activeFilters,
          active_filters: activeFilterDetails,
          data_mode: dataMode,
        })),
      );
    }
    void api.trackEvent(
      "search_completed",
      counts.then(({ budgetCount, resultsCount, dataMode }) => ({
        search_id: searchId,
        budget,
        sort,
        budget_results_count: budgetCount,
        results_count: resultsCount,
        active_filter_count: activeFilters,
        active_filters: activeFilterDetails,
        query_present: Boolean(filters.query.trim()),
        data_mode: dataMode,
      })),
    );
  }, [
    resultsReady,
    prepared,
    partialResults,
    search.sid,
    queryClient,
    hasServerFilters,
    loadedPage,
    menuPeriod,
    mergePrices,
    unfilteredCount,
    budget,
    sort,
    visibleOffers.length,
    activeFilters,
    activeFilterDetails,
    filters,
    visibleDataMode,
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
    setFilters(
      key === "cat"
        ? { cat: joinList(nextFilters.categories) }
        : { brand: joinList(nextFilters.brands), hide: joinList(nextFilters.hiddenBrands) },
      { type, value, active: !current.includes(value) },
    );
  };

  const toggleSoon = () => {
    const active = !filters.soon;
    setFilters({ soon: active ? 1 : undefined }, { type: "soon", value: "soon", active });
  };

  const selectStation = (next: MetroStation | undefined, expanded = false) => {
    const value = next ? `m-${next.id}` : undefined;
    const wide = next && expanded ? 1 : undefined;
    if (search.metro === value && search.metroWide === wide) return;

    setFilters(
      { metro: value, metroWide: wide },
      { type: "metro", value: next?.id ?? station?.id, active: Boolean(next) },
    );
  };

  const resetFilters = () => {
    if (resettableFilters === 0) return;
    setQueryInput("");
    setFilters(
      {
        q: undefined,
        cat: undefined,
        brand: undefined,
        hide: undefined,
        soon: undefined,
      },
      { cleared: resettableFilters },
    );
  };

  const toggleCategory = (value: string) =>
    toggleFilter("cat", "category", filters.categories, value);

  const clearCategories = () => {
    if (filters.categories.length === 0) return;
    setFilters({ cat: undefined }, { cleared: filters.categories.length });
  };

  const clearCategoriesButton =
    filters.categories.length > 0 ? (
      <Button variant="outline" onClick={clearCategories}>
        {copy.filters.clearCategories}
      </Button>
    ) : null;

  const brandName = (slug: string) =>
    brands?.find((brand) => brandSlug(brand) === slug)?.name ?? slug;
  const activeLabels = [
    ...filters.categories.map(
      (value) => copy.filters.categories[value as keyof typeof copy.filters.categories] ?? value,
    ),
    ...filters.brands.map(brandName),
    ...filters.hiddenBrands.map((value) => copy.filters.hiddenBrandChip(brandName(value))),
    ...(filters.soon ? [copy.filters.soon] : []),
    ...(urlQuery ? [`«${urlQuery}»`] : []),
  ];

  const back = { budget, sort, q: search.q, metro: search.metro, metroWide: search.metroWide };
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
            want={<WantPicker selected={filters.categories} onToggle={toggleCategory} />}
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


      <section aria-labelledby="results-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2
            id="results-title"
            ref={resultsHeading}
            tabIndex={-1}
            className="scroll-mt-4 font-display text-xl leading-snug font-bold"
            data-price-ceiling={usingPagedCatalog ? loadedPage?.priceCeiling : undefined}
          >
            {resultsReady
              ? partialResults || (prepared && loadedPage?.hasMore)
                ? copy.catalog.firstPage(cardsToShow, budget)
                : copy.catalog.found(visibleOffers.length, budget)
              : copy.catalog.resultsTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <SortToggle value={sort} onChange={(next) => apply(budget, next)} />
            <BrandFilter
              brands={brands ?? []}
              selected={filters.brands}
              onToggle={(value) => toggleFilter("brand", "brand", filters.brands, value)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={filters.soon}
              onClick={toggleSoon}
            >
              {copy.filters.soon}
            </Button>
          </div>
        </div>
        <ActiveFilters labels={activeLabels} keepsStation={hasStation} onReset={resetFilters} />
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

        {!usingPagedCatalog && offers.isError ? (
          <ErrorState title={copy.catalog.errorTitle} onRetry={() => void offers.refetch()} />
        ) : stationLoadFailed ? (
          <ErrorState title={copy.metro.error} onRetry={() => void metroCatalog.refetch()} />
        ) : brandLoadFailed ? (
          <ErrorState
            title={copy.catalog.errorTitle}
            onRetry={() => void catalogBrands.refetch()}
          />
        ) : catalogOffers === undefined || waitingForFilters ? (
          <OfferGridSkeleton label={copy.catalog.loading} />
        ) : isEmpty ? (
          <div className={cn("transition-opacity", isStale && "opacity-50")}>
            {cheapestPrice !== null ? (
              <EmptyState
                title={copy.catalog.emptyTitle}
                hint={copy.catalog.cheapest(cheapestPrice)}
              >
                <Button variant="outline" onClick={() => pick(cheapestPrice)}>
                  {copy.catalog.showUpTo(cheapestPrice)}
                </Button>
                {clearCategoriesButton}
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
                {clearCategoriesButton}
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
              {clearCategoriesButton}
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
                .slice(0, cardsToShow)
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
            {(usingPagedCatalog ? catalogPages.hasNextPage : visibleOffers.length > cardsToShow) &&
            !isStale ? (
              <Button
                type="button"
                variant="outline"
                className="self-center"
                disabled={usingPagedCatalog && catalogPages.isFetching}
                onClick={() => {
                  if (usingPagedCatalog) {
                    void catalogPages.fetchNextPage({ cancelRefetch: false });
                  } else {
                    setExpandedResults({ key: resultsKey, limit: cardsToShow + CARDS_PER_BATCH });
                  }
                }}
              >
                {usingPagedCatalog && catalogPages.isFetchingNextPage
                  ? copy.catalog.loading
                  : usingPagedCatalog && catalogPages.isFetchNextPageError
                    ? copy.catalog.retryMore
                    : copy.catalog.showMore}
              </Button>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
