import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createSupabaseContext } from "npm:@supabase/server";

const allowedOrigins = new Set([
  "https://ruble-bite-radar.lovable.app",
  "https://id-preview--a86b5cde-b2d3-4a26-b640-97239df7797c.lovable.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const jsonHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
});

function response(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders(origin) });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: jsonHeaders(origin) });
  if (req.method !== "POST") return response({ error: "method_not_allowed" }, 405, origin);
  if (!origin || !allowedOrigins.has(origin)) return response({ error: "origin_not_allowed" }, 403, origin);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return response({ error: "sign_in_required" }, 401, origin);
  const { data: context, error: contextError } = await createSupabaseContext(req, { auth: "user" });
  if (contextError || !context) return response({ error: "sign_in_required" }, 401, origin);

  const { data: authData, error: authError } = await context.supabase.auth.getUser();
  const user = authData.user;
  const email = user?.email?.trim().toLowerCase();
  if (authError || !user || user.is_anonymous || !user.email_confirmed_at || !email) {
    return response({ error: "sign_in_required" }, 401, origin);
  }

  const { data: allowed, error: allowlistError } = await context.supabaseAdmin
    .from("analytics_admins")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  if (allowlistError) return response({ error: "analytics_unavailable" }, 503, origin);
  if (!allowed) return response({ error: "not_authorized" }, 403, origin);

  let input: { period_days?: unknown; include_test?: unknown; data_mode?: unknown };
  try {
    input = await req.json();
  } catch {
    return response({ error: "invalid_request" }, 400, origin);
  }

  const periodDays = [7, 30, 90].includes(Number(input.period_days)) ? Number(input.period_days) : 7;
  const includeTest = input.include_test === true;
  const dataMode = ["all", "demo", "real", "mixed"].includes(String(input.data_mode))
    ? String(input.data_mode)
    : "all";

  const { data, error } = await context.supabaseAdmin.rpc("analytics_dashboard_summary_aligned", {
    p_days: periodDays,
    p_include_test: includeTest,
    p_data_mode: dataMode,
  });
  if (error) return response({ error: "analytics_unavailable" }, 503, origin);
  return response(data, 200, origin);
});
