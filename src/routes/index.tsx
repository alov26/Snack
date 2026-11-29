import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpDown, FileText, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { BudgetForm } from "@/components/BudgetForm";
import { OfferCard } from "@/components/OfferCard";
import { OfferGridSkeleton } from "@/components/Skeletons";
import { SortToggle } from "@/components/SortToggle";
import { EmptyState, ErrorState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useOffers } from "@/hooks/useOffers";
import { api, type SortOrder } from "@/lib/api";
import { validateBudget } from "@/lib/budget";
import { DEBOUNCE_MS, DEFAULT_BUDGET } from "@/lib/config";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";
import { DEFAULT_SORT, parseCatalogSearch } from "@/lib/search";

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

const STEP_ICONS = [Wallet, ArrowUpDown, FileText] as const;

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

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void api.trackEvent("catalog_opened");
  }, []);

  const lastSearch = useRef<string | null>(null);
  const resultsCount = offers.isSuccess ? offers.data.length : null;
  useEffect(() => {
    if (resultsCount === null || !isValid || !isSettled) return;
    const key = `${budget}|${sort}`;
    if (lastSearch.current === key) return;
    lastSearch.current = key;
    void api.trackEvent("search_completed", { budget, sort, results_count: resultsCount });
  }, [resultsCount, isValid, isSettled, budget, sort]);

  const submit = () => {
    if (typed === null) return;
    if (typed === budget) void offers.refetch();
    else apply(typed, sort);
  };

  const pick = (amount: number) => {
    setInput(String(amount));
    apply(amount, sort);
  };

  const back = { budget, sort };
  const largerChips = copy.catalog.emptyChips.filter((chip) => chip.value > budget);

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-4 py-6 sm:py-10">
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="sticker flex flex-col gap-5 rounded-[20px] bg-yellow p-5 sm:p-8">
          <h1 className="uppercase">{copy.catalog.title}</h1>
          <p className="max-w-xl text-lg">{copy.catalog.lead}</p>
          <BudgetForm
            value={input}
            invalid={!isValid}
            onChange={setInput}
            onSubmit={submit}
            onPick={pick}
          />
        </div>

        <div className="sticker flex flex-col gap-4 rounded-[20px] bg-sky p-5 sm:p-8">
          <h2 className="font-display text-lg font-bold uppercase">{copy.catalog.stepsTitle}</h2>
          <ol className="flex flex-col gap-3">
            {copy.catalog.steps.map((step, index) => {
              const Icon = STEP_ICONS[index] ?? Wallet;
              return (
                <li key={step} className="flex items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-ink bg-card font-display font-extrabold">
                    {index + 1}
                  </span>
                  <span className="flex-1 font-semibold">{step}</span>
                  <Icon {...iconProps} className="size-6 shrink-0" />
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {isValid ? (
        <section aria-labelledby="results-title" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h2 id="results-title" className="font-display text-xl leading-snug font-bold">
              {isSettled && offers.isSuccess
                ? copy.catalog.found(offers.data.length, budget)
                : copy.catalog.resultsTitle}
            </h2>
            <SortToggle value={sort} onChange={(next) => apply(budget, next)} />
          </div>

          {!isSettled || offers.isPending ? (
            <OfferGridSkeleton label={copy.catalog.loading} />
          ) : offers.isError ? (
            <ErrorState title={copy.catalog.errorTitle} onRetry={() => void offers.refetch()} />
          ) : offers.data.length === 0 ? (
            <EmptyState title={copy.catalog.emptyTitle} hint={copy.catalog.emptyHint}>
              {largerChips.map((chip) => (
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
          ) : (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {offers.data.map((offer, index) => (
                <li key={offer.id}>
                  <OfferCard offer={offer} index={index} from="catalog" back={back} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
