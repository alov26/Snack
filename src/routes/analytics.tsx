import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, CalendarDays, LockKeyhole, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { useAnalyticsDashboard } from "@/hooks/useAnalyticsDashboard";
import {
  api,
  type AnalyticsUser,
  type AnalyticsPeriod as Period,
  type AnalyticsDataMode as DataMode,
} from "@/lib/api";
import {
  analyticsCards,
  analyticsDiagnostics,
  analyticsEventRows,
  analyticsFilterRows,
} from "@/lib/analytics";
import { copy } from "@/lib/copy";
import { formatAnalyticsPercent as percent, formatNumber as number } from "@/lib/format";
import { iconProps } from "@/lib/icons";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: copy.meta.analyticsTitle },
      { name: "description", content: copy.meta.analyticsDescription },
      { property: "og:title", content: copy.meta.analyticsTitle },
      { property: "og:description", content: copy.meta.analyticsDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const [user, setUser] = useState<AnalyticsUser | null>(null);
  const [period, setPeriod] = useState<Period>(7);
  const [dataMode, setDataMode] = useState<DataMode>("all");
  const [includeTest, setIncludeTest] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [authError, setError] = useState("");
  const [authBusy, setBusy] = useState(true);

  const queryClient = useQueryClient();
  const report = useAnalyticsDashboard(user?.id, {
    period_days: period,
    include_test: includeTest,
    data_mode: dataMode,
  });
  const dashboard = report.data ?? null;
  const busy = authBusy || Boolean(user && report.isFetching);
  const error = authError || (report.error instanceof Error ? report.error.message : "");
  const loadDashboard = () => report.refetch();

  useEffect(() => {
    let active = true;
    void api
      .getAnalyticsSession()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setBusy(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : copy.analytics.connectionError);
        setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function sendSignInLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      await api.sendAnalyticsSignInLink(normalizedEmail, `${window.location.origin}/analytics`);
      setMessage(copy.analytics.linkSent);
    } catch {
      setError(copy.analytics.signInError);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    await api.signOutAnalytics();
    setUser(null);
    queryClient.removeQueries({ queryKey: ["analytics-dashboard"] });
    setBusy(false);
  }

  if (!user) {
    if (busy) {
      return (
        <div
          role="status"
          className="mx-auto max-w-[1120px] px-4 py-16 text-center text-muted-foreground"
        >
          {copy.analytics.checking}
        </div>
      );
    }
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-[1120px] items-center justify-center px-4 py-10">
        <section
          className="sticker w-full max-w-md rounded-[20px] bg-card p-6 sm:p-8"
          aria-labelledby="analytics-login-title"
        >
          <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-yellow">
            <LockKeyhole {...iconProps} />
          </div>
          <h1 id="analytics-login-title" className="font-display text-2xl font-bold">
            {copy.analytics.loginTitle}
          </h1>
          <p className="mt-2 text-muted-foreground">{copy.analytics.loginHint}</p>
          <form onSubmit={sendSignInLink} className="mt-6 flex flex-col gap-3">
            <label htmlFor="analytics-email" className="text-sm font-semibold">
              {copy.analytics.email}
            </label>
            <input
              id="analytics-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 rounded-xl border border-border bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" disabled={busy} className="mt-1">
              {busy ? copy.analytics.wait : copy.analytics.signIn}
            </Button>
          </form>
          {message ? (
            <p role="status" className="mt-4 text-sm text-muted-foreground">
              {message}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck {...iconProps} className="mt-0.5 size-4 shrink-0" />
            {copy.analytics.anonymousHint}
          </p>
        </section>
      </div>
    );
  }

  const cards = dashboard ? analyticsCards(dashboard) : [];
  const diagnostics = dashboard ? analyticsDiagnostics(dashboard) : null;

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 py-6 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <BarChart3 {...iconProps} />
            {copy.analytics.report}
          </p>
          <h1 className="font-display text-3xl font-extrabold uppercase sm:text-4xl">
            {copy.analytics.title}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadDashboard()}
            disabled={busy}
          >
            <RefreshCw {...iconProps} className={busy ? "animate-spin" : ""} />
            {copy.analytics.refresh}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void signOut()} disabled={busy}>
            <LogOut {...iconProps} />
            {copy.analytics.signOut}
          </Button>
        </div>
      </header>

      <aside className="sticker rounded-2xl bg-yellow p-4" role="note">
        <p className="font-semibold">{copy.analytics.disclaimer}</p>
      </aside>

      <section
        className="sticker flex flex-wrap items-end gap-4 rounded-2xl bg-card p-4"
        aria-label={copy.analytics.settings}
      >
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {copy.analytics.period}
          <select
            value={period}
            onChange={(event) => setPeriod(Number(event.target.value) as Period)}
            className="h-10 min-w-36 rounded-xl border border-border bg-background px-3"
          >
            <option value={7}>{copy.analytics.periods[7]}</option>
            <option value={30}>{copy.analytics.periods[30]}</option>
            <option value={90}>{copy.analytics.periods[90]}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {copy.analytics.catalog}
          <select
            value={dataMode}
            onChange={(event) => setDataMode(event.target.value as DataMode)}
            className="h-10 min-w-36 rounded-xl border border-border bg-background px-3"
          >
            <option value="all">{copy.analytics.modes.all}</option>
            <option value="demo">{copy.analytics.modes.demo}</option>
            <option value="real">{copy.analytics.modes.real}</option>
            <option value="mixed">{copy.analytics.modes.mixed}</option>
          </select>
        </label>
        <label className="inline-flex h-10 items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={includeTest}
            onChange={(event) => setIncludeTest(event.target.checked)}
            className="size-4 accent-primary"
          />
          {copy.analytics.includeTest}
        </label>
        {dashboard ? (
          <p className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays {...iconProps} className="size-4" />
            {copy.analytics.updated(new Date(dashboard.generated_at).toLocaleString("ru-RU"))}
          </p>
        ) : null}
      </section>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {busy && !dashboard ? (
        <p role="status" className="py-10 text-center text-muted-foreground">
          {copy.analytics.loading}
        </p>
      ) : null}
      {!busy && dashboard ? (
        <>
          <section
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-label={copy.analytics.mainMetrics}
          >
            {cards.map((card) => (
              <article key={card.title} className="sticker rounded-2xl bg-card p-5">
                <p className="text-sm text-muted-foreground">{card.title}</p>
                <p className="mt-2 font-display text-2xl font-bold">{card.value}</p>
                <p className="mt-1 text-sm text-muted-foreground">{card.detail}</p>
              </article>
            ))}
          </section>

          {diagnostics ? (
            <section aria-labelledby="analytics-diagnostics-title">
              <h2 id="analytics-diagnostics-title" className="font-display text-xl font-bold">
                {copy.analytics.diagnostics}
              </h2>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <Metric label={copy.analytics.allSaved} value={diagnostics.savedUsers} />
                <Metric
                  label={copy.analytics.sourceAmongViews}
                  value={diagnostics.sourceAmongViews}
                />
              </dl>
            </section>
          ) : null}

          <section
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
            aria-label={copy.analytics.searchAndFilters}
          >
            <article className="sticker rounded-2xl bg-card p-5">
              <h2 className="font-display text-xl font-bold">{copy.analytics.search}</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <Metric label={copy.analytics.searches} value={number(dashboard.searches.count)} />
                <Metric
                  label={copy.analytics.noResults}
                  value={`${number(dashboard.searches.no_result_count)} · ${percent(dashboard.searches.no_result_rate)}`}
                />
                <Metric
                  label={copy.analytics.withFilters}
                  value={`${number(dashboard.searches.filtered_count)} · ${percent(dashboard.searches.filtered_rate)}`}
                />
                <Metric
                  label={copy.analytics.filteredZero}
                  value={`${number(dashboard.searches.filtered_zero_count)} · ${percent(dashboard.searches.filtered_zero_rate)}`}
                />
              </dl>
            </article>
            <article className="sticker rounded-2xl bg-card p-5">
              <h2 className="font-display text-xl font-bold">{copy.analytics.filters}</h2>
              {dashboard.filters.length ? (
                <DataTable
                  headers={copy.analytics.filterHeaders}
                  rows={analyticsFilterRows(dashboard.filters)}
                />
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">{copy.analytics.noDataYet}</p>
              )}
            </article>
          </section>

          <section
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
            aria-label={copy.analytics.eventsAndQuality}
          >
            <article className="sticker rounded-2xl bg-card p-5">
              <h2 className="font-display text-xl font-bold">{copy.analytics.events}</h2>
              {dashboard.event_counts.length ? (
                <DataTable
                  headers={copy.analytics.eventHeaders}
                  rows={analyticsEventRows(dashboard.event_counts)}
                />
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">{copy.analytics.noDataYet}</p>
              )}
            </article>
            <article className="sticker rounded-2xl bg-card p-5">
              <h2 className="font-display text-xl font-bold">{copy.analytics.quality}</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <Metric label={copy.analytics.events} value={number(dashboard.quality.events)} />
                <Metric
                  label={copy.analytics.missingDataMode}
                  value={number(dashboard.quality.missing_data_mode)}
                />
                <Metric
                  label={copy.analytics.missingSearchId}
                  value={number(dashboard.quality.searches_missing_search_id)}
                />
                <Metric
                  label={copy.analytics.missingBudgetResults}
                  value={number(dashboard.quality.searches_missing_budget_results_count)}
                />
                <Metric
                  label={copy.analytics.missingFilterCount}
                  value={number(dashboard.quality.searches_missing_active_filter_count)}
                />
                <Metric
                  label={copy.analytics.filtersCleared}
                  value={number(dashboard.quality.filters_cleared)}
                />
              </dl>
            </article>
          </section>
          <p className="text-xs text-muted-foreground">{copy.analytics.definitions}</p>
        </>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-background p-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}

function DataTable({ headers, rows }: { headers: readonly string[]; rows: string[][] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            {headers.map((header) => (
              <th
                key={header}
                className="border-b border-border px-2 py-2 font-semibold text-muted-foreground"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row[0]}-${index}`}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="border-b border-border/70 px-2 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
