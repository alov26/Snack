import { describe, expect, it } from "vitest";
import type { DashboardData } from "@/lib/api";
import {
  analyticsCards,
  analyticsDiagnostics,
  analyticsEventRows,
  analyticsFilterRows,
} from "@/lib/analytics";
import { formatAnalyticsPercent } from "@/lib/format";

// Local contract fixture only: never sent to the app, collector, or database.
const report: DashboardData = {
  period_days: 7,
  include_test: false,
  data_mode: "demo",
  generated_at: "2026-12-05T17:47:00Z",
  funnel: {
    unique_visitors: 20,
    non_empty_search_users: 12,
    conversion_to_results: 0.6,
    offer_view_users: 8,
    conversion_results_to_view: 0.67,
    favorite_saved_after_view_users: 2,
    conversion_view_to_favorite: 0.37,
    favorite_saved_users: 5,
    source_click_users: 3,
    conversion_source_click: 0.19,
    conversion_view_to_source_click: 0.43,
  },
  searches: {
    count: 15,
    no_result_count: 3,
    no_result_rate: 0.2,
    filtered_count: 4,
    filtered_rate: 0.27,
    filtered_zero_count: 1,
    filtered_zero_rate: 0.25,
  },
  choice_time: { median_seconds: 10, completed_sessions: 2 },
  event_counts: [],
  filters: [{ type: "category", value: "burgers", session_count: 3, count: 7 }],
  quality: {
    events: 0,
    missing_data_mode: 0,
    searches_missing_search_id: 0,
    searches_missing_budget_results_count: 0,
    searches_missing_active_filter_count: 0,
    filters_missing_results_count_after: 0,
    filters_cleared: 0,
  },
};

describe("Aligned analytics contract (no client-side conversion calculation)", () => {
  it("uses saves after viewing the same offer for the mandatory saving metric", () => {
    const card = analyticsCards(report)[3];
    expect(card?.value).toBe("2");
    // The ratio deliberately differs from 2/8: respect the server value.
    expect(card?.detail.match(/[\d,]+\s*%/)?.[0].replace(/\s/g, "")).toBe("37%");
  });

  it("uses conversion_source_click, not the diagnostic view-to-click ratio", () => {
    const card = analyticsCards(report)[4];
    expect(card?.value).toBe("3");
    expect(card?.detail.match(/[\d,]+\s*%/)?.[0].replace(/\s/g, "")).toBe("19%");
  });

  it("keeps all successful saves after results including list saves as a separate diagnostic", () => {
    expect(analyticsDiagnostics(report).savedUsers).toBe("5");
  });

  it("keeps the source-click share among card viewers as a separate diagnostic", () => {
    expect(analyticsDiagnostics(report).sourceAmongViews.replace(/\s/g, "")).toBe("43%");
  });

  it("uses unique sessions and activation counts separately for filters", () => {
    expect(analyticsFilterRows(report.filters)[0]?.slice(2)).toEqual(["3", "7"]);
  });

  it("merges legacy Telegram event names into the required DZ №3 names", () => {
    expect(analyticsEventRows([
      { name: "telegram_send_sent", count: 2 },
      { name: "telegram_send_ok", count: 1 },
      { name: "telegram_send_already_sent", count: 1 },
      { name: "telegram_send_already", count: 3 },
      { name: "telegram_send_failed", count: 4 },
      { name: "telegram_send_error", count: 2 },
      { name: "search_completed", count: 8 },
    ])).toEqual([
      ["search_completed", "8"],
      ["telegram_send_already", "4"],
      ["telegram_send_error", "6"],
      ["telegram_send_ok", "3"],
    ]);
  });

  it("shows no data for a null server ratio, rather than treating it as zero percent", () => {
    expect(formatAnalyticsPercent(null)).toBe("нет данных");
    expect(formatAnalyticsPercent(0).replace(/\s/g, "")).toBe("0%");
  });
});
