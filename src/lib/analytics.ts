import type { DashboardData } from "./api";
import { copy } from "./copy";
import { formatAnalyticsPercent as percent, formatNumber as number } from "./format";

/** Presentation only: the aligned RPC is the sole authority for metric values. */
export function analyticsCards(dashboard: DashboardData) {
  return [
    {
      title: copy.analytics.visitors,
      value: number(dashboard.funnel.unique_visitors),
      detail: copy.analytics.visitorsDetail,
    },
    {
      title: copy.analytics.results,
      value: number(dashboard.funnel.non_empty_search_users),
      detail: copy.analytics.fromVisitors(percent(dashboard.funnel.conversion_to_results)),
    },
    {
      title: copy.analytics.views,
      value: number(dashboard.funnel.offer_view_users),
      detail: copy.analytics.fromResults(percent(dashboard.funnel.conversion_results_to_view)),
    },
    {
      title: copy.analytics.savedAfterView,
      value: number(dashboard.funnel.favorite_saved_after_view_users),
      detail: copy.analytics.fromViews(percent(dashboard.funnel.conversion_view_to_favorite)),
    },
    {
      title: copy.analytics.sourceClicks,
      value: number(dashboard.funnel.source_click_users),
      detail: copy.analytics.fromVisitors(percent(dashboard.funnel.conversion_source_click)),
    },
    {
      title: copy.analytics.choiceTime,
      value:
        dashboard.choice_time.median_seconds === null
          ? copy.analytics.noData
          : copy.analytics.seconds(Math.round(dashboard.choice_time.median_seconds)),
      detail: copy.analytics.completedSessions(number(dashboard.choice_time.completed_sessions)),
    },
  ];
}

export function analyticsDiagnostics(dashboard: DashboardData) {
  return {
    savedUsers: number(dashboard.funnel.favorite_saved_users),
    sourceAmongViews: percent(dashboard.funnel.conversion_view_to_source_click),
  };
}

export function analyticsFilterRows(filters: DashboardData["filters"]) {
  return filters
    .slice(0, 8)
    .map((filter) => [
      filter.type,
      filter.value,
      number(filter.session_count),
      number(filter.count),
    ]);
}

/** Keep old Telegram event rows readable under the event names required by DZ №3. */
export function analyticsEventRows(events: DashboardData["event_counts"]) {
  const legacyNames: Record<string, string> = {
    telegram_send_sent: "telegram_send_ok",
    telegram_send_already_sent: "telegram_send_already",
    telegram_send_failed: "telegram_send_error",
  };
  const counts = new Map<string, number>();
  for (const event of events) {
    const name = legacyNames[event.name] ?? event.name;
    counts.set(name, (counts.get(name) ?? 0) + event.count);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => [name, number(count)]);
}
