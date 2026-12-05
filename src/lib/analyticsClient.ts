import { createClient } from "@supabase/supabase-js";

let analyticsClient: ReturnType<typeof createClient> | undefined;

export function getAnalyticsClient() {
  if (analyticsClient) return analyticsClient;

  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Не настроено подключение к аналитике.");

  analyticsClient = createClient(url, key, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
      storageKey: "perekus.analytics.auth",
    },
  });
  return analyticsClient;
}
