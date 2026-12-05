import { copy } from "../copy";
import { getAnalyticsClient } from "./analyticsClient";

export type AnalyticsPeriod = 7 | 30 | 90;
export type AnalyticsDataMode = "all" | "demo" | "real" | "mixed";
export type AnalyticsUser = { id: string };
export type AnalyticsOptions = {
  period_days: AnalyticsPeriod;
  include_test: boolean;
  data_mode: AnalyticsDataMode;
};
export type DashboardData = {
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
    favorite_saved_after_view_users: number;
    conversion_view_to_favorite: number | null;
    favorite_saved_users: number;
    source_click_users: number;
    conversion_source_click: number | null;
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
  filters: Array<{ type: string; value: string; session_count: number; count: number }>;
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

async function readFunctionError(error: { context?: unknown }) {
  if (error.context instanceof Response) {
    try {
      const body = (await error.context.clone().json()) as { error?: string };
      return body.error;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

// Team analytics always uses its existing separate auth session, not the catalog mode.
export const analyticsApi = {
  async getAnalyticsSession(): Promise<AnalyticsUser | null> {
    const { data, error } = await getAnalyticsClient().auth.getSession();
    if (error) throw new Error(copy.analytics.sessionError);
    return data.session?.user ?? null;
  },
  async getAnalyticsDashboard(options: AnalyticsOptions): Promise<DashboardData> {
    const { data, error } = await getAnalyticsClient().functions.invoke<DashboardData>(
      "analytics-dashboard",
      { body: options },
    );
    if (error) {
      const code = await readFunctionError(error);
      if (code === "not_authorized") throw new Error(copy.analytics.notAuthorized);
      if (code === "sign_in_required") throw new Error(copy.analytics.signInRequired);
      throw new Error(copy.analytics.loadError);
    }
    if (!data) throw new Error(copy.analytics.loadError);
    return data;
  },
  async sendAnalyticsSignInLink(email: string, redirectTo: string): Promise<void> {
    const { error } = await getAnalyticsClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
    });
    if (error) throw error;
  },
  async signOutAnalytics(): Promise<void> {
    const { error } = await getAnalyticsClient().auth.signOut();
    if (error) throw error;
  },
};
