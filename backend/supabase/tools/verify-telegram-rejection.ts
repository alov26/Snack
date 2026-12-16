import assert from "node:assert/strict";
import { PGlite } from "npm:@electric-sql/pglite@0.6.3";

// Test transport only. Postgres and Telegram Bot API are real. No deployed function,
// account credentials, or real Telegram recipient is used by this check.
const database = await PGlite.create();
const testUser = crypto.randomUUID();
const testSession = crypto.randomUUID();
const testOrigin = "http://127.0.0.1:5173";
const databaseUrl = "http://127.0.0.1:8888";
const testToken = "INVALID_QA_TOKEN";
const webhookSecret = crypto.randomUUID();
const publicKey = "fixture-public-key";
const serviceKey = "fixture-service-key";
const settings = {
  SUPABASE_URL: databaseUrl,
  SUPABASE_ANON_KEY: publicKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  TELEGRAM_BOT_TOKEN: testToken,
  TELEGRAM_BOT_USERNAME: "snack_qa_fixture_bot",
  TELEGRAM_IS_TEST: "true",
  TELEGRAM_WEBHOOK_SECRET: webhookSecret,
};

await database.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
`);
for (
  const migration of [
    "001_schema.sql",
    "006_telegram_sends.sql",
    "007_telegram_event_names.sql",
  ]
) {
  await database.exec(
    await Deno.readTextFile(new URL(`../${migration}`, import.meta.url)),
  );
}
await database.query("insert into auth.users values ($1)", [testUser]);
await database.exec(`
  insert into brands (id, name, official_url) values ('qa', 'QA', 'https://example.com');
  insert into offers (id, brand_id, title, price, composition, conditions, channels,
    source_url, checked_at, is_demo)
  values ('qa-offer', 'qa', 'Проверка отказа', 100, '{}', '', '{}',
    'https://example.com', current_date, true);
`);

let rejection:
  | { httpStatus: number; ok: boolean; errorCode: number }
  | undefined;
const originalFetch = globalThis.fetch;
const originalServe = Deno.serve;
const previous = new Map(
  Object.keys(settings).map((key) => [key, Deno.env.get(key)]),
);
for (const [key, value] of Object.entries(settings)) Deno.env.set(key, value);

function request(path: string, value: unknown, fromTelegram = false) {
  return new Request(`http://localhost/telegram-send${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(fromTelegram
        ? { "X-Telegram-Bot-Api-Secret-Token": webhookSecret }
        : { authorization: "Bearer fixture-user-session", origin: testOrigin }),
    },
    body: JSON.stringify(value),
  });
}

async function databaseRequest(req: Request, url: URL) {
  const path = url.pathname;
  if (path === "/auth/v1/user") return Response.json({ id: testUser });
  assert.equal(req.headers.get("apikey"), serviceKey);

  if (path === "/rest/v1/offers") {
    const result = await database.query(
      `
      select o.id, o.title, o.price, o.city, o.conditions, o.is_demo, o.source_url,
             o.valid_from, o.valid_to, jsonb_build_object('id', b.id, 'name', b.name) as brand
      from offers o join brands b on b.id = o.brand_id where o.id = $1
    `,
      [url.searchParams.get("id")?.slice(3)],
    );
    return Response.json(result.rows);
  }
  if (path === "/rest/v1/telegram_sends" && req.method === "POST") {
    const row = await req.json();
    const result = await database.query(
      `
      insert into telegram_sends (user_id, session_id, offer_id, brand_id, message,
        is_demo, data_mode, is_test) values ($1, $2, $3, $4, $5, $6, $7, $8)
      returning request_id, expires_at
    `,
      [
        row.user_id,
        row.session_id,
        row.offer_id,
        row.brand_id,
        row.message,
        row.is_demo,
        row.data_mode,
        row.is_test,
      ],
    );
    return Response.json(result.rows[0], { status: 201 });
  }
  if (path === "/rest/v1/telegram_sends") {
    const result = await database.query(
      `
      select status, expires_at, updated_at from telegram_sends where request_id = $1 and user_id = $2
    `,
      [
        url.searchParams.get("request_id")?.slice(3),
        url.searchParams.get("user_id")?.slice(3),
      ],
    );
    return Response.json(result.rows);
  }
  const args = await req.json();
  if (path === "/rest/v1/rpc/telegram_claim_send") {
    const result = await database.query<{ message: string | null }>(
      "select telegram_claim_send($1, $2) as message",
      [args.p_request_id, args.p_chat_id],
    );
    return Response.json(result.rows[0].message);
  }
  assert.equal(path, "/rest/v1/rpc/telegram_finish_send");
  await database.query("select telegram_finish_send($1, $2, $3, $4)", [
    args.p_request_id,
    args.p_status,
    args.p_message_id,
    args.p_error_code,
  ]);
  return new Response(null, { status: 204 });
}

try {
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.origin === databaseUrl) return await databaseRequest(req, url);
    assert.equal(url.origin, "https://api.telegram.org");
    assert.equal(url.pathname, `/bot${testToken}/sendMessage`);
    const response = await originalFetch(req);
    const body = await response.clone().json();
    rejection = {
      httpStatus: response.status,
      ok: body.ok,
      errorCode: body.error_code,
    };
    return response;
  };

  let handler!: (req: Request) => Promise<Response>;
  Deno.serve = ((callback: typeof handler) => {
    handler = callback;
  }) as typeof Deno.serve;
  await import("../functions/telegram-send/index.ts");
  const create = await handler(request("", {
    action: "create",
    offer_id: "qa-offer",
    session_id: testSession,
    data_mode: "demo",
  }));
  assert.equal(create.status, 200);
  const { request_id: id, status: initial } = await create.json();
  assert.equal(initial, "pending");
  const start = request("/webhook", {
    message: {
      text: `/start ${id.replaceAll("-", "")}`,
      chat: { id: 1, type: "private" },
    },
  }, true);
  assert.equal((await handler(start.clone())).status, 200);
  assert.deepEqual(rejection, { httpStatus: 404, ok: false, errorCode: 404 });
  const status = await handler(
    request("", { action: "status", request_id: id }),
  );
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { status: "error" });

  const before = rejection;
  assert.equal((await handler(start)).status, 200);
  assert.equal(
    rejection,
    before,
    "replayed start must not call Telegram again",
  );
  const evidence = await database.query(
    `
    select t.request_id, t.created_at, t.status, t.error_code, t.is_test,
           t.telegram_message_id is not null as delivered, e.name as event_name
    from public.telegram_sends t
    join public.events e on e.params ->> 'request_id' = t.request_id::text
    where t.request_id = $1
  `,
    [id],
  );
  assert.equal(evidence.rows.length, 1);
  assert.deepEqual(evidence.rows[0], {
    ...evidence.rows[0],
    status: "error",
    error_code: "telegram_404",
    is_test: true,
    delivered: false,
    event_name: "telegram_send_error",
  });
  console.log(
    JSON.stringify(
      { telegram: rejection, journal: evidence.rows[0], replayedCalls: 0 },
      null,
      2,
    ),
  );
} finally {
  globalThis.fetch = originalFetch;
  Deno.serve = originalServe;
  for (const [key, value] of previous) {
    if (value === undefined) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }
  await database.close();
}
