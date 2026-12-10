import {
  validateCorrection,
  validateEvent,
  ValidationError,
} from "../_shared/validation.js";
import {
  digest,
  equal,
  gatewayIdentity,
  hmac,
  intakeMode,
} from "../_shared/security.js";

// Inject dependencies for executable local tests. Never logs request bodies, tokens, or IPs.
export function createHandler(
  { env, createClient, fetcher = fetch, now = () => Date.now() },
) {
  return async (request) => {
    const origin = request.headers.get("origin");
    const allowed = (env("ALLOWED_ORIGINS") || "").split(",").map((x) =>
      x.trim()
    ).filter(Boolean);
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Vary": "Origin",
    };
    if (origin && allowed.includes(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
    }
    const reply = (status, body) =>
      new Response(JSON.stringify(body), { status, headers });
    if (origin && !allowed.includes(origin)) {
      return reply(403, { error: "Origin is not allowed." });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers":
            "content-type, apikey, authorization, x-ava-dev-token",
        },
      });
    }
    if (request.method !== "POST") {
      return reply(405, { error: "POST required." });
    }
    const mode = intakeMode(env);
    if (mode === "disabled") {
      return reply(503, {
        error: "Public submissions are closed. Nothing was saved.",
      });
    }
    if (
      !env("SUPABASE_URL") || !env("AVA_SERVER_KEY") ||
      !env("RATE_LIMIT_HASH_SECRET")
    ) return reply(503, { error: "Submission service is not configured." });
    if (
      !request.headers.get("content-type")?.toLowerCase().startsWith(
        "application/json",
      )
    ) return reply(415, { error: "JSON required." });
    try {
      let size = 0;
      const chunks = [];
      const reader = request.body?.getReader();
      if (!reader) return reply(400, { error: "Request body required." });
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 24000) {
          await reader.cancel();
          return reply(413, { error: "Request is too large." });
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      let ip, actor;
      if (mode === "protected_test") {
        if (
          !equal(
            request.headers.get("x-ava-dev-token"),
            env("DEV_SUBMISSION_TOKEN"),
          )
        ) return reply(403, { error: "Protected test token required." });
        actor = await hmac(env("RATE_LIMIT_HASH_SECRET"), "protected-test");
      } else {
        ip = await gatewayIdentity(
          request.headers,
          raw,
          env("GATEWAY_HMAC_SECRET"),
          now(),
        );
        if (!ip) {
          return reply(403, { error: "Verified intake gateway required." });
        }
        actor = await hmac(env("RATE_LIMIT_HASH_SECRET"), ip);
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply(400, { error: "Invalid JSON." });
      }
      if (
        !body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some((k) =>
          !["kind", "payload", "turnstile_token"].includes(k)
        )
      ) return reply(400, { error: "Invalid envelope fields." });
      if (!["event", "correction"].includes(body.kind)) {
        return reply(400, { error: "Invalid submission kind." });
      }
      const payload = body.kind === "event"
        ? validateEvent(body.payload)
        : validateCorrection(body.payload);
      const db = createClient(env("SUPABASE_URL"), env("AVA_SERVER_KEY"), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      let tokenHash = null;
      if (mode === "public") {
        const token = body.turnstile_token;
        if (typeof token !== "string" || !token || token.length > 2048) {
          return reply(400, { error: "Complete the verification challenge." });
        }
        tokenHash = await digest(token);
      }
      // Limit attempts before external verification. Signed IP comes from our Worker, never caller-supplied forwarding headers.
      const limit = await db.rpc("consume_intake_limit", {
        p_actor: actor,
        p_route: body.kind,
        p_token_hash: tokenHash,
      });
      if (limit.error) {
        return reply(503, {
          error: "Rate-limit service unavailable. Nothing was saved.",
        });
      }
      if (limit.data !== true) {
        return reply(429, {
          error: "Too many requests or reused verification. Try again later.",
        });
      }
      if (mode === "public") {
        const verification = await fetcher(
          "https://challenges.cloudflare.com/turnstile/v0/siteverify",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              secret: env("TURNSTILE_SECRET_KEY"),
              response: body.turnstile_token,
              remoteip: ip,
            }),
            signal: AbortSignal.timeout(10000),
          },
        );
        if (!verification.ok) {
          return reply(503, { error: "Verification service unavailable." });
        }
        const result = await verification.json();
        const hostnames = env("TURNSTILE_HOSTNAMES").split(",").map((x) =>
          x.trim()
        );
        if (
          result.success !== true || !hostnames.includes(result.hostname) ||
          result.action !== `ava_${body.kind}`
        ) {
          return reply(403, {
            error: "Verification failed. Complete a new challenge.",
          });
        }
      }
      // Reject associations with drafts/nonexistent records; do not disclose their content.
      const related = body.kind === "event"
        ? payload.related_incident_id
        : payload.record_id;
      if (related) {
        const table =
          body.kind === "event" || payload.record_type === "incident"
            ? "incidents"
            : "events";
        const result = await db.from(table).select("id").eq("id", related).eq(
          "publication_status",
          "published",
        ).neq("source_type", "test").maybeSingle();
        if (result.error) return reply(503, { error: "Record lookup failed." });
        if (!result.data) {
          return reply(400, {
            error: "Referenced published record not found.",
          });
        }
      }
      // Stable semantic fingerprint: CAPTCHA and server fields cannot change deduplication.
      const { organizer_contact, submitter_contact, ...publicFingerprint } =
        payload;
      const dedupe_hash = await digest(
        JSON.stringify({ kind: body.kind, ...publicFingerprint }),
      );
      const table = body.kind === "event"
        ? "event_submissions"
        : "correction_reports";
      const row = {
        ...payload,
        dedupe_hash,
        source_type: mode === "protected_test"
          ? "test"
          : "community_submission",
      };
      if (body.kind === "event") row.moderation_status = "pending";
      else row.status = "pending";
      const idField = body.kind === "event" ? "submission_id" : "report_id";
      const result = await db.from(table).insert(row).select(idField).single();
      if (result.error) {
        if (result.error.code === "23505") {
          return reply(409, {
            error:
              "An identical submission already exists. No new record was created.",
          });
        }
        return reply(503, {
          error: "Database write failed. No success was confirmed.",
        });
      }
      if (!result.data?.[idField]) {
        return reply(503, {
          error: "Database confirmation missing. No success was confirmed.",
        });
      }
      return reply(201, {
        id: result.data[idField],
        status: "pending",
        test: mode === "protected_test",
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        return reply(400, { error: error.message });
      }
      return reply(503, {
        error: "Submission could not be completed. No success was confirmed.",
      });
    }
  };
}
