import test from "node:test";
import assert from "node:assert/strict";
import worker from "../infrastructure/intake-worker.js";
import { gatewayIdentity } from "../supabase/functions/_shared/security.js";

const env = {
  PUBLIC_SUBMISSIONS_ENABLED: "true",
  GATEWAY_HMAC_SECRET: "test-gateway-secret".repeat(3),
  EDGE_URL: "https://edge.example.org/functions/v1/community-submit",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_TEST_ONLY",
  ALLOWED_ORIGINS: "https://atlas.example.org",
};
function request(body = "{}", headers = {}) {
  return new Request("https://intake.example.org", {
    method: "POST",
    headers: {
      Origin: "https://atlas.example.org",
      "Content-Type": "application/json",
      "CF-Connecting-IP": "203.0.113.10",
      ...headers,
    },
    body,
  });
}
test("Worker is closed by default and rejects unsafe transport, origin and oversized payloads", async () => {
  assert.equal((await worker.fetch(request(), {})).status, 503);
  assert.equal(
    (await worker.fetch(request(), {
      ...env,
      EDGE_URL: "http://edge.example.org",
    })).status,
    503,
  );
  assert.equal(
    (await worker.fetch(
      request("{}", { Origin: "https://untrusted.example" }),
      env,
    )).status,
    403,
  );
  assert.equal(
    (await worker.fetch(request("x".repeat(24001)), env)).status,
    413,
  );
});
test("Worker overwrites caller signature fields and signs exact body with trusted network IP", async (t) => {
  const body = '{"kind":"event","payload":{"title":"TEST"}}';
  let called = false;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    called = true;
    assert.equal(url, env.EDGE_URL);
    assert.equal(init.body, body);
    assert.equal(
      await gatewayIdentity(
        new Headers(init.headers),
        body,
        env.GATEWAY_HMAC_SECRET,
      ),
      "203.0.113.10",
    );
    assert.equal(init.headers["apikey"], env.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(init.redirect, "error");
    return Response.json({ status: "pending", id: "TEST_ONLY" }, {
      status: 201,
    });
  });
  const response = await worker.fetch(
    request(body, { "x-ava-ip": "spoofed", "x-ava-signature": "spoofed" }),
    env,
  );
  assert.equal(called, true);
  assert.equal(response.status, 201);
  assert.equal(
    response.headers.get("Access-Control-Allow-Origin"),
    "https://atlas.example.org",
  );
});
