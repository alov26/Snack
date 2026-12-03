interface ImportMetaEnv {
  readonly VITE_API_MODE?: "mock" | "supabase";
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_CATALOG_MODE?: "demo" | "real";
  readonly VITE_ANALYTICS_IS_TEST?: "true" | "false";
}
