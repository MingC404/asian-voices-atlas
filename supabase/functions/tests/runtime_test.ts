import { createHandler } from "../community-submit/handler.js";
import { localInstant } from "../_shared/validation.js";
import { gatewayIdentity, hmac } from "../_shared/security.js";

Deno.test("Deno handler is closed without configuration and never creates a DB client", async () => {
  let created = false;
  const handler = createHandler({
    env: () => undefined,
    createClient: () => {
      created = true;
      throw new Error("Unexpected DB access");
    },
  });
  const response = await handler(
    new Request("https://example.org", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }),
  );
  if (response.status !== 503 || created) {
    throw new Error("Intake was not closed");
  }
});
Deno.test("Deno Temporal and WebCrypto behave consistently with local server tests", async () => {
  if (
    localInstant("2027-02-15T18:00", "America/New_York") !==
      "2027-02-15T23:00:00Z"
  ) throw new Error("Timezone conversion failed");
  const stamp = String(Date.now()),
    ip = "203.0.113.10",
    raw = "{}",
    secret = "test-only-secret".repeat(4);
  const headers = new Headers({
    "x-ava-ip": ip,
    "x-ava-timestamp": stamp,
    "x-ava-signature": await hmac(secret, `${stamp}\n${ip}\n${raw}`),
  });
  if (await gatewayIdentity(headers, raw, secret) !== ip) {
    throw new Error("Signed gateway validation failed");
  }
  if (await gatewayIdentity(headers, "tampered", secret) !== null) {
    throw new Error("Tampering accepted");
  }
});
