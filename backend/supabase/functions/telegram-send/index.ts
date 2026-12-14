import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { readOfferAddress } from "../_shared/offerAddress.ts";

const env = Deno.env;
const url = env.get("SUPABASE_URL")!;
const publicKey = env.get("SUPABASE_ANON_KEY")!;
const db = createClient(url, env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const botToken = env.get("TELEGRAM_BOT_TOKEN") ?? "";
const botName = env.get("TELEGRAM_BOT_USERNAME") ?? "";
const isTest = env.get("TELEGRAM_IS_TEST") === "true";
const webhookSecret =
  env.get("TELEGRAM_WEBHOOK_SECRET") ||
  (isTest && botToken
    ? createHash("sha256").update(`snack:telegram-webhook:${botToken}`).digest("hex")
    : "");
const origins = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  ...(env.get("TELEGRAM_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu;
const isUuid = (value: unknown): value is string =>
  typeof value === "string" && uuidPattern.test(value);
const encoder = new TextEncoder();

class RequestError extends Error {
  constructor(
    readonly status: number,
    code: string,
  ) {
    super(code);
  }
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const value: unknown = await req.json().catch(() => null);
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new RequestError(400, "invalid_request");
  }
  return value as Record<string, unknown>;
}

async function userId(req: Request) {
  const jwt = /^Bearer (\S+)$/iu.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!jwt) throw new RequestError(401, "sign_in_required");
  const client = createClient(url, publicKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.getUser(jwt);
  if (error || !data.user) throw new RequestError(401, "sign_in_required");
  return data.user.id;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function createRequest(owner: string, input: Record<string, unknown>) {
  const { offer_id, address, search_id, session_id, data_mode } = input;
  if (
    typeof offer_id !== "string" ||
    !offer_id ||
    offer_id.length > 300 ||
    (address !== undefined && (typeof address !== "string" || !address || address.length > 350)) ||
    !isUuid(session_id)
  )
    throw new RequestError(400, "invalid_request");

  const { data: offer, error } = await db
    .from("offers")
    .select(
      "id, title, price, city, conditions, is_demo, source_url, valid_from, valid_to, brand:brands!inner(id, name)",
    )
    .eq("id", offer_id)
    .maybeSingle();
  if (error) throw new RequestError(503, "catalog_unavailable");
  const today = new Date().toISOString().slice(0, 10);
  if (
    !offer ||
    (offer.valid_from && offer.valid_from > today) ||
    (offer.valid_to && offer.valid_to < today)
  ) {
    throw new RequestError(404, "offer_unavailable");
  }
  const brand = Array.isArray(offer.brand) ? offer.brand[0] : offer.brand;
  if (!brand) throw new RequestError(404, "offer_unavailable");
  const location = readOfferAddress({ ...offer, brand });
  if (address !== undefined && location?.address !== address) {
    throw new RequestError(400, "invalid_address");
  }

  const source = URL.canParse(offer.source_url) ? new URL(offer.source_url) : null;
  const lines = [
    escapeHtml(offer.title.slice(0, 700)),
    `${escapeHtml(brand.name.slice(0, 200))} · ${offer.price} ₽`,
  ];
  if (address) lines.push(`Адрес: ${escapeHtml(address)}`);
  if (source && ["http:", "https:"].includes(source.protocol) && source.href.length <= 1200) {
    lines.push(`<a href="${escapeHtml(source.href)}">Источник акции</a>`);
  }
  if (address) {
    const destination =
      offer.city && !address.toLowerCase().startsWith(offer.city.toLowerCase())
        ? `${offer.city}, ${address}`
        : address;
    const route = new URL("https://yandex.ru/maps/");
    route.searchParams.set("rtext", `~${destination}`);
    route.searchParams.set("rtt", "auto");
    lines.push(`<a href="${escapeHtml(route.href)}">Построить маршрут</a>`);
  }

  const { data, error: insertError } = await db
    .from("telegram_sends")
    .insert({
      user_id: owner,
      session_id,
      search_id: isUuid(search_id) ? search_id : undefined,
      offer_id,
      brand_id: brand.id,
      address,
      message: lines.join("\n"),
      is_demo: offer.is_demo,
      data_mode: data_mode === "demo" || data_mode === "mixed" ? data_mode : "real",
      is_test: isTest || input.is_test === true,
    })
    .select("request_id, expires_at")
    .single();
  if (insertError) throw new RequestError(503, "request_unavailable");
  const start = data.request_id.replaceAll("-", "");
  return { ...data, status: "pending", bot_url: `https://t.me/${botName}?start=${start}` };
}

async function readStatus(owner: string, id: unknown): Promise<{ status: string }> {
  if (!isUuid(id)) throw new RequestError(400, "invalid_request");
  const { data, error } = await db
    .from("telegram_sends")
    .select("status, expires_at, updated_at")
    .eq("request_id", id)
    .eq("user_id", owner)
    .maybeSingle();
  if (error) throw new RequestError(503, "status_unavailable");
  if (!data) throw new RequestError(404, "request_not_found");
  if (data.status === "sending" && Date.parse(data.updated_at) <= Date.now() - 90_000) {
    await finishSend(id, "uncertain", null, "delivery_unknown");
    return readStatus(owner, id);
  }
  if (data.status === "sending") return { status: "pending" };
  if (data.status === "pending" && Date.parse(data.expires_at) <= Date.now()) {
    return { status: "expired" };
  }
  return { status: data.status };
}

async function finishSend(
  id: string,
  status: string,
  messageId: number | null,
  errorCode: string | null,
) {
  const { error } = await db.rpc("telegram_finish_send", {
    p_request_id: id,
    p_status: status,
    p_message_id: messageId,
    p_error_code: errorCode,
  });
  if (error) throw new RequestError(503, "journal_unavailable");
}

async function recordTelegramResult(requestId: string, chatId: number, message: string) {
  let response: Response | undefined;
  let result: { ok?: boolean; result?: { message_id?: number }; error_code?: number } | null = null;
  try {
    response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(12_000),
    });
    result = await response.json();
  } catch {
    // A lost response can follow a successful delivery.
  }
  if (response?.ok && result?.ok && Number.isSafeInteger(result.result?.message_id)) {
    await finishSend(requestId, "sent", result.result!.message_id!, null);
  } else if (result?.ok === false && response && response.status >= 400 && response.status < 500) {
    await finishSend(requestId, "error", null, `telegram_${response.status}`);
  } else {
    await finishSend(requestId, "uncertain", null, "delivery_unknown");
  }
}

async function webhook(req: Request) {
  const received = encoder.encode(req.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "");
  const expected = encoder.encode(webhookSecret);
  if (
    !expected.length ||
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    throw new RequestError(403, "invalid_webhook_secret");
  }
  const input = await readBody(req);
  const message = input.message as
    { text?: unknown; chat?: { type?: string; id?: number } } | undefined;
  if (message?.chat?.type !== "private" || typeof message.text !== "string") return { ok: true };
  const chatId = message.chat.id;
  if (typeof chatId !== "number" || !Number.isSafeInteger(chatId) || chatId <= 0)
    return { ok: true };
  const start = /^\/start(?:@([a-z0-9_]+))? ([a-f0-9]{32})$/iu.exec(message.text.trim());
  if (!start || (start[1] && start[1].toLowerCase() !== botName.toLowerCase())) return { ok: true };
  const requestId = start[2].replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/u, "$1-$2-$3-$4-$5");
  const { data, error } = await db.rpc("telegram_claim_send", {
    p_request_id: requestId,
    p_chat_id: chatId,
  });
  if (error) throw new RequestError(503, "claim_unavailable");
  if (typeof data === "string") await recordTelegramResult(requestId, chatId, data);
  return { ok: true };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const isWebhook = new URL(req.url).pathname.endsWith("/webhook");
  const headers = {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": origin && origins.has(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
  try {
    if (!isWebhook && origin && !origins.has(origin))
      throw new RequestError(403, "origin_not_allowed");
    if (!isWebhook && req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method !== "POST") throw new RequestError(405, "method_not_allowed");
    if (!botToken || !/^[a-z0-9_]+$/iu.test(botName) || !webhookSecret) {
      throw new RequestError(503, "telegram_unavailable");
    }
    if (isWebhook) return Response.json(await webhook(req), { headers });
    const owner = await userId(req);
    const input = await readBody(req);
    switch (input.action) {
      case "create":
        return Response.json(await createRequest(owner, input), { headers });
      case "status":
        return Response.json(await readStatus(owner, input.request_id), { headers });
      default:
        throw new RequestError(400, "invalid_request");
    }
  } catch (error) {
    const known = error instanceof RequestError;
    return Response.json(
      { error: known ? error.message : "telegram_unavailable" },
      {
        status: known ? error.status : 503,
        headers,
      },
    );
  }
});
