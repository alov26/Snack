import { createClient } from "@supabase/supabase-js";

let analyticsClient: ReturnType<typeof createClient> | undefined;

export function getAnalyticsClient() {
  if (analyticsClient) return analyticsClient;

  // These are public client settings. RLS and the server allowlist protect data access.
  const url = import.meta.env.VITE_SUPABASE_URL || "https://bxtqwlkmjxalsiuusgdq.supabase.co";
  const key =
    import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_ISfwahotOclu7iLtx7XdIA_YmQqzMhc";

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
