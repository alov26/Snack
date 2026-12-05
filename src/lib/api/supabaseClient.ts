import {
  createClient,
  isAuthRetryableFetchError,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { ApiError } from "./types";

let client: SupabaseClient | undefined;
let pendingUserId: Promise<string> | undefined;

export function getSupabaseClient(): SupabaseClient {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL || "https://bxtqwlkmjxalsiuusgdq.supabase.co";
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_ISfwahotOclu7iLtx7XdIA_YmQqzMhc";
  if (typeof window === "undefined") throw new ApiError("unknown");

  try {
    client = createClient(url, key, { auth: { detectSessionInUrl: false } });
    return client;
  } catch {
    throw new ApiError("unknown");
  }
}

export function supabaseError(
  error: { code?: string | undefined; message: string },
  status?: number,
): ApiError {
  if (
    status === 0 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    isAuthRetryableFetchError(error)
  ) {
    return new ApiError("network", error.message);
  }
  if (
    status === 401 ||
    status === 403 ||
    error.code === "42501" ||
    error.code === "anonymous_provider_disabled"
  ) {
    return new ApiError("forbidden", error.message);
  }
  if (status === 404 || error.code === "23503") {
    return new ApiError("not_found", error.message);
  }
  return new ApiError("unknown", error.message);
}

async function restoreOrCreateUser(): Promise<string> {
  const { auth } = getSupabaseClient();
  const existing = await auth.getSession();
  if (existing.error) throw supabaseError(existing.error, existing.error.status);
  if (existing.data.session) return existing.data.session.user.id;

  const created = await auth.signInAnonymously();
  if (created.error) throw supabaseError(created.error, created.error.status);
  if (!created.data.session) throw new ApiError("unknown");
  return created.data.session.user.id;
}

export function getSupabaseUserId(): Promise<string> {
  if (!pendingUserId) {
    const locks = window.navigator.locks;
    const restore = locks
      ? Promise.resolve(locks.request("perekus.supabase.sign-in", restoreOrCreateUser))
      : restoreOrCreateUser();
    pendingUserId = restore.finally(() => {
      pendingUserId = undefined;
    });
  }
  return pendingUserId;
}
