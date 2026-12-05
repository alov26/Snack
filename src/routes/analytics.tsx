import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, CalendarDays, LockKeyhole, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";

import { Button } from "@/components/ui/button";
import { getAnalyticsClient } from "@/lib/analyticsClient";
import { iconProps } from "@/lib/icons";

type Period = 7 | 30 | 90;
type DataMode = "all" | "demo" | "real" | "mixed";
type DashboardData = {
  period_days: number;
  include_test: boolean;
  data_mode: string;
  generated_at: string;
  funnel: {
    unique_visitors: number;
    non_empty_search_users: number;
    conversion_to_results: number | null;
    offer_view_users: number;
    conversion_results_to_view: number | null;
    favorite_saved_users: number;
    conversion_results_to_favorite: number | null;
    source_click_users: number;
    conversion_view_to_source_click: number | null;
  };
  searches: {
    count: number;
    no_result_count: number;
    no_result_rate: number | null;
    filtered_count: number;
    filtered_rate: number | null;
    filtered_zero_count: number;
    filtered_zero_rate: number | null;
  };
  choice_time: { median_seconds: number | null; completed_sessions: number };
  event_counts: Array<{ name: string; count: number }>;
  filters: Array<{ type: string; value: string; count: number }>;
  quality: {
    events: number;
    missing_data_mode: number;
    searches_missing_search_id: number;
    searches_missing_budget_results_count: number;
    searches_missing_active_filter_count: number;
    filters_missing_results_count_after: number;
    filters_cleared: number;
  };
};

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Аналитика — Перекус" },
      { name: "description", content: "Внутренняя аналитика проекта Перекус." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [period, setPeriod] = useState<Period>(7);
  const [dataMode, setDataMode] = useState<DataMode>("all");
  const [includeTest, setIncludeTest] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  const loadDashboard = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const { data, error: invokeError } = await getAnalyticsClient().functions.invoke<DashboardData>(
        "analytics-dashboard",
        { body: { period_days: period, include_test: includeTest, data_mode: dataMode } },
      );
      if (invokeError) {
        const body = await readFunctionError(invokeError);
        if (body === "not_authorized") throw new Error("У этого адреса нет доступа к дашборду.");
        if (body === "sign_in_required") throw new Error("Войди по адресу из списка команды.");
        throw new Error("Не удалось загрузить показатели. Попробуй обновить страницу.");
      }
      setDashboard(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось загрузить показатели.");
      setDashboard(null);
    } finally {
      setBusy(false);
    }
  }, [dataMode, includeTest, period]);

  useEffect(() => {
    let active = true;
    try {
      const client = getAnalyticsClient();
      void client.auth.getSession().then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError("Не удалось проверить вход. Обнови страницу.");
        const currentUser = data.session?.user ?? null;
        setUser(currentUser);
        setBusy(false);
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не настроено подключение к аналитике.");
      setBusy(false);
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) void loadDashboard();
  }, [user, loadDashboard]);

  async function sendSignInLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const { error: signInError } = await getAnalyticsClient().auth.signInWithOtp({
        email: normalizedEmail,
        options: { emailRedirectTo: `${window.location.origin}/analytics`, shouldCreateUser: true },
      });
      if (signInError) throw signInError;
      setMessage("Ссылка для входа отправлена. Открой её в этом браузере.");
    } catch {
      setError("Не удалось отправить ссылку. Проверь адрес и настройки входа по почте.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    await getAnalyticsClient().auth.signOut();
    setUser(null);
    setDashboard(null);
    setBusy(false);
  }

  const percent = (value: number | null) =>
    value === null ? "нет данных" : new Intl.NumberFormat("ru-RU", { style: "percent", maximumFractionDigits: 1 }).format(value);
  const number = (value: number) => new Intl.NumberFormat("ru-RU").format(value);

  if (!user) {
    if (busy) {
      return <div role="status" className="mx-auto max-w-[1120px] px-4 py-16 text-center text-muted-foreground">Проверяю доступ…</div>;
    }
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-[1120px] items-center justify-center px-4 py-10">
        <section className="sticker w-full max-w-md rounded-[20px] bg-card p-6 sm:p-8" aria-labelledby="analytics-login-title">
          <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-yellow">
            <LockKeyhole {...iconProps} />
          </div>
          <h1 id="analytics-login-title" className="font-display text-2xl font-bold">Аналитика команды</h1>
          <p className="mt-2 text-muted-foreground">Вход доступен только адресам из списка проекта.</p>
          <form onSubmit={sendSignInLink} className="mt-6 flex flex-col gap-3">
            <label htmlFor="analytics-email" className="text-sm font-semibold">Рабочая почта</label>
            <input id="analytics-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <Button type="submit" disabled={busy} className="mt-1">{busy ? "Подожди…" : "Получить ссылку для входа"}</Button>
          </form>
          {message ? <p role="status" className="mt-4 text-sm text-muted-foreground">{message}</p> : null}
          {error ? <p role="alert" className="mt-4 text-sm text-destructive">{error}</p> : null}
          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck {...iconProps} className="mt-0.5 size-4 shrink-0" />Анонимный вход каталога не открывает аналитику.</p>
        </section>
      </div>
    );
  }

  const cards = dashboard ? [
    { title: "Уникальные посетители", value: number(dashboard.funnel.unique_visitors), detail: "анонимные ID браузера" },
    { title: "Непустая подборка", value: number(dashboard.funnel.non_empty_search_users), detail: `${percent(dashboard.funnel.conversion_to_results)} от посетителей` },
    { title: "Открыли карточку", value: number(dashboard.funnel.offer_view_users), detail: `${percent(dashboard.funnel.conversion_results_to_view)} от подборок` },
    { title: "Сохранили", value: number(dashboard.funnel.favorite_saved_users), detail: `${percent(dashboard.funnel.conversion_results_to_favorite)} от подборок` },
    { title: "Перешли к источнику", value: number(dashboard.funnel.source_click_users), detail: `${percent(dashboard.funnel.conversion_view_to_source_click)} от просмотров` },
    { title: "Медиана до выбора", value: dashboard.choice_time.median_seconds === null ? "нет данных" : `${Math.round(dashboard.choice_time.median_seconds)} с`, detail: `${number(dashboard.choice_time.completed_sessions)} завершённых сессий` },
  ] : [];

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 py-6 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground"><BarChart3 {...iconProps} />Внутренний отчёт команды</p>
          <h1 className="font-display text-3xl font-extrabold uppercase sm:text-4xl">Аналитика «Перекус»</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={() => void loadDashboard()} disabled={busy}><RefreshCw {...iconProps} className={busy ? "animate-spin" : ""} />Обновить</Button>
          <Button type="button" variant="ghost" onClick={() => void signOut()} disabled={busy}><LogOut {...iconProps} />Выйти</Button>
        </div>
      </header>

      <aside className="sticker rounded-2xl bg-yellow p-4" role="note">
        <p className="font-semibold">Учебные данные. Акции вымышлены; эти показатели не подтверждают спрос на реальные предложения.</p>
      </aside>

      <section className="sticker flex flex-wrap items-end gap-4 rounded-2xl bg-card p-4" aria-label="Настройки отчёта">
        <label className="flex flex-col gap-1 text-sm font-semibold">Период
          <select value={period} onChange={(event) => setPeriod(Number(event.target.value) as Period)} className="h-10 min-w-36 rounded-xl border border-border bg-background px-3">
            <option value={7}>Последние 7 дней</option><option value={30}>Последние 30 дней</option><option value={90}>Последние 90 дней</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Каталог
          <select value={dataMode} onChange={(event) => setDataMode(event.target.value as DataMode)} className="h-10 min-w-36 rounded-xl border border-border bg-background px-3">
            <option value="all">Все режимы</option><option value="demo">Учебный</option><option value="real">Реальный</option><option value="mixed">Смешанный</option>
          </select>
        </label>
        <label className="inline-flex h-10 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={includeTest} onChange={(event) => setIncludeTest(event.target.checked)} className="size-4 accent-primary" />Включить тестовые сессии</label>
        {dashboard ? <p className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays {...iconProps} className="size-4" />Обновлено {new Date(dashboard.generated_at).toLocaleString("ru-RU")}</p> : null}
      </section>

      {error ? <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{error}</p> : null}
      {busy && !dashboard ? <p role="status" className="py-10 text-center text-muted-foreground">Загружаю показатели…</p> : null}
      {!busy && dashboard ? <>
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Основные метрики">
          {cards.map((card) => <article key={card.title} className="sticker rounded-2xl bg-card p-5"><p className="text-sm text-muted-foreground">{card.title}</p><p className="mt-2 font-display text-2xl font-bold">{card.value}</p><p className="mt-1 text-sm text-muted-foreground">{card.detail}</p></article>)}
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Поиск и фильтры">
          <article className="sticker rounded-2xl bg-card p-5"><h2 className="font-display text-xl font-bold">Поиск</h2><dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <Metric label="Завершённые поиски" value={number(dashboard.searches.count)} /><Metric label="Без результата" value={`${number(dashboard.searches.no_result_count)} · ${percent(dashboard.searches.no_result_rate)}`} /><Metric label="С фильтрами" value={`${number(dashboard.searches.filtered_count)} · ${percent(dashboard.searches.filtered_rate)}`} /><Metric label="С фильтрами и без результата" value={`${number(dashboard.searches.filtered_zero_count)} · ${percent(dashboard.searches.filtered_zero_rate)}`} />
          </dl></article>
          <article className="sticker rounded-2xl bg-card p-5"><h2 className="font-display text-xl font-bold">Чаще включали фильтры</h2>
            {dashboard.filters.length ? <DataTable headers={["Тип", "Значение", "Включения"]} rows={dashboard.filters.slice(0, 8).map((filter) => [filter.type, filter.value, number(filter.count)])} /> : <p className="mt-3 text-sm text-muted-foreground">Пока нет данных</p>}
          </article>
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="События и качество данных">
          <article className="sticker rounded-2xl bg-card p-5"><h2 className="font-display text-xl font-bold">События</h2>{dashboard.event_counts.length ? <DataTable headers={["Событие", "Количество"]} rows={dashboard.event_counts.map((item) => [item.name, number(item.count)])} /> : <p className="mt-3 text-sm text-muted-foreground">Пока нет данных</p>}</article>
          <article className="sticker rounded-2xl bg-card p-5"><h2 className="font-display text-xl font-bold">Качество данных</h2><dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <Metric label="События" value={number(dashboard.quality.events)} /><Metric label="Без data_mode" value={number(dashboard.quality.missing_data_mode)} /><Metric label="Поиски без search_id" value={number(dashboard.quality.searches_missing_search_id)} /><Metric label="Поиски без числа до фильтров" value={number(dashboard.quality.searches_missing_budget_results_count)} /><Metric label="Поиски без числа фильтров" value={number(dashboard.quality.searches_missing_active_filter_count)} /><Metric label="Сброс фильтров" value={number(dashboard.quality.filters_cleared)} />
          </dl></article>
        </section>
        <p className="text-xs text-muted-foreground">Переход к акции означает только клик по первоисточнику, не покупку. Конверсии считаются по последовательным событиям одной сессии; нулевой знаменатель показан как «нет данных».</p>
      </> : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-background p-3"><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>;
}

function DataTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{headers.map((header) => <th key={header} className="border-b border-border px-2 py-2 font-semibold text-muted-foreground">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${row[0]}-${index}`}>{row.map((cell, cellIndex) => <td key={cellIndex} className="border-b border-border/70 px-2 py-2">{cell}</td>)}</tr>)}</tbody></table></div>;
}

async function readFunctionError(error: { context?: unknown }) {
  const context = error.context;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json() as { error?: string };
      return body.error ?? "unknown";
    } catch {
      return "unknown";
    }
  }
  return "unknown";
}
