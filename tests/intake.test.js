import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/community-submit/handler.js";
import {
  gatewayIdentity,
  hmac,
  intakeMode,
} from "../supabase/functions/_shared/security.js";
import { correctionInput, eventInput } from "./fixtures.js";

const config = {
  SUBMISSION_MODE: "protected_test",
  DEV_SUBMISSION_TOKEN: "t".repeat(40),
  RATE_LIMIT_HASH_SECRET: "r".repeat(40),
  SUPABASE_URL: "https://test.invalid",
  AVA_SERVER_KEY: "server-only-test-placeholder",
  ALLOWED_ORIGINS: "https://atlas.example.org",
};
function fixture(overrides = {}, options = {}) {
  const env = { ...config, ...overrides },
    calls = { inserts: [], limits: [], verification: 0 };
  const db = {
    rpc: async (name, args) => {
      calls.limits.push(args);
      return { data: options.limit ?? true, error: options.limitError || null };
    },
    from(table) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        neq() {
          return this;
        },
        async maybeSingle() {
          return {
            data: options.missingRecord
              ? null
              : { id: correctionInput.record_id },
            error: null,
          };
        },
        insert(row) {
          calls.inserts.push({ table, row });
          return this;
        },
        async single() {
          return options.writeError
            ? { error: { code: options.writeError } }
            : {
              data: {
                submission_id: "11111111-1111-4111-8111-111111111111",
                report_id: "22222222-2222-4222-8222-222222222222",
              },
            };
        },
      };
    },
  };
  const handler = createHandler({
    env: (name) => env[name],
    createClient: () => db,
    fetcher: async () => {
      calls.verification++;
      return Response.json(
        options.verification ||
          { success: true, hostname: "atlas.example.org", action: "ava_event" },
      );
    },
  });
  async function request(payload = eventInput, extra = {}) {
    const raw = JSON.stringify({
      kind: extra.kind || "event",
      payload,
      turnstile_token: extra.token || "test-captcha",
    });
    const headers = {
      "Content-Type": "application/json",
      "Origin": "https://atlas.example.org",
      "x-ava-dev-token": env.DEV_SUBMISSION_TOKEN,
      ...extra.headers,
    };
    if (extra.sign) {
      const stamp = String(Date.now());
      Object.assign(headers, {
        "x-ava-ip": "203.0.113.10",
        "x-ava-timestamp": stamp,
        "x-ava-signature": await hmac(
          env.GATEWAY_HMAC_SECRET,
          `${stamp}\n203.0.113.10\n${raw}`,
        ),
      });
    }
    return handler(
      new Request("https://edge.example.org/community-submit", {
        method: "POST",
        headers,
        body: raw,
      }),
    );
  }
  return { request, calls, handler };
}
const publicEnv = {
  SUBMISSION_MODE: "public",
  PUBLIC_SUBMISSIONS_ENABLED: "true",
  TURNSTILE_SECRET_KEY: "not-a-real-secret",
  TURNSTILE_HOSTNAMES: "atlas.example.org",
  GATEWAY_HMAC_SECRET: "g".repeat(40),
};
test("closed by default, protected test requires secret, no accidental public enable", async () => {
  assert.equal(intakeMode(() => undefined), "disabled");
  assert.equal(
    intakeMode((k) =>
      ({
        ...config,
        SUBMISSION_MODE: "public",
        PUBLIC_SUBMISSIONS_ENABLED: "true",
      })[k]
    ),
    "disabled",
  );
  assert.equal(
    (await fixture({ SUBMISSION_MODE: "disabled" }).request()).status,
    503,
  );
  const f = fixture();
  assert.equal(
    (await f.request(eventInput, { headers: { "x-ava-dev-token": "wrong" } }))
      .status,
    403,
  );
  assert.equal(f.calls.inserts.length, 0);
  const success = await f.request();
  assert.equal(success.status, 201);
  const body = await success.json();
  assert.equal(body.status, "pending");
  assert.equal(body.test, true);
  assert.ok(body.id);
  assert.equal(f.calls.inserts[0].row.moderation_status, "pending");
  assert.equal(f.calls.inserts[0].row.source_type, "test");
  assert.equal(f.calls.inserts[0].row.reviewed_at, undefined);
});
test("handler repeats field validation and rejects all administrator fields", async () => {
  for (
    const fields of [
      { moderation_status: "approved" },
      { reviewed_at: "2027-01-01" },
      { published_event_id: correctionInput.record_id },
      { submission_id: correctionInput.record_id },
      { source_type: "curated" },
      { title: "a".repeat(161) },
      { official_url: "file:///etc/passwd" },
      { longitude: -200, latitude: 20 },
      { end_local: "2020-01-01T00:00" },
    ]
  ) {
    const f = fixture();
    assert.equal((await f.request({ ...eventInput, ...fields })).status, 400);
    assert.equal(f.calls.inserts.length, 0);
  }
});
test("public route requires signed gateway + CAPTCHA hostname/action, fails closed on limits", async () => {
  const f = fixture(publicEnv);
  assert.equal((await f.request()).status, 403);
  assert.equal(f.calls.inserts.length, 0);
  const ok = await f.request(eventInput, { sign: true });
  assert.equal(ok.status, 201);
  assert.equal(f.calls.verification, 1);
  assert.equal(f.calls.inserts[0].row.source_type, "community_submission");
  for (
    const verification of [{ success: false }, {
      success: true,
      hostname: "attacker.example",
      action: "ava_event",
    }, { success: true, hostname: "atlas.example.org", action: "wrong" }]
  ) {
    const invalid = fixture(publicEnv, { verification });
    assert.equal(
      (await invalid.request(eventInput, { sign: true })).status,
      403,
    );
    assert.equal(invalid.calls.inserts.length, 0);
  }
  const rate = fixture(publicEnv, { limit: false });
  assert.equal((await rate.request(eventInput, { sign: true })).status, 429);
  assert.equal(rate.calls.verification, 0);
  assert.equal(rate.calls.inserts.length, 0);
  const failed = fixture(publicEnv, { limitError: { message: "unavailable" } });
  assert.equal((await failed.request(eventInput, { sign: true })).status, 503);
  assert.equal(failed.calls.inserts.length, 0);
});
test("no false success on write failure or duplicate; private correction intake", async () => {
  for (const [code, status] of [["23505", 409], ["42501", 503]]) {
    const f = fixture({}, { writeError: code });
    const response = await f.request();
    assert.equal(response.status, status);
    assert.equal((await response.json()).id, undefined);
  }
  const f = fixture();
  const response = await f.request(correctionInput, { kind: "correction" });
  assert.equal(response.status, 201);
  assert.equal(f.calls.inserts[0].table, "correction_reports");
  assert.equal(f.calls.inserts[0].row.status, "pending");
  const missing = fixture({}, { missingRecord: true });
  assert.equal(
    (await missing.request(correctionInput, { kind: "correction" })).status,
    400,
  );
  assert.equal(missing.calls.inserts.length, 0);
});
test("oversized body, CORS and signed identity replay window", async () => {
  const f = fixture();
  assert.equal(
    (await f.request({ ...eventInput, description: "x".repeat(25000) })).status,
    413,
  );
  assert.equal(
    (await f.request(eventInput, {
      headers: { Origin: "https://attacker.example" },
    })).status,
    403,
  );
  const raw = "{}",
    secret = "g".repeat(40),
    stamp = String(Date.now()),
    ip = "203.0.113.7";
  const headers = new Headers({
    "x-ava-ip": ip,
    "x-ava-timestamp": stamp,
    "x-ava-signature": await hmac(secret, `${stamp}\n${ip}\n${raw}`),
  });
  assert.equal(await gatewayIdentity(headers, raw, secret), ip);
  assert.equal(await gatewayIdentity(headers, "tampered", secret), null);
  assert.equal(
    await gatewayIdentity(headers, raw, secret, Date.now() + 120000),
    null,
  );
});
