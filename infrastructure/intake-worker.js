// Deploy only after security acceptance. Browser -> Worker -> signed Edge request.
// Store GATEWAY_HMAC_SECRET with `wrangler secret put`; never in a public asset.
import { equal, hmac } from "../supabase/functions/_shared/security.js";
export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin");
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((x) => x.trim());
    const cors = {
      "Vary": "Origin",
      "Cache-Control": "no-store",
      ...(origin && allowed.includes(origin)
        ? { "Access-Control-Allow-Origin": origin }
        : {}),
    };
    const fail = (status, message) =>
      new Response(JSON.stringify({ error: message }), {
        status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    if (
      env.PUBLIC_SUBMISSIONS_ENABLED !== "true" || !env.GATEWAY_HMAC_SECRET ||
      env.GATEWAY_HMAC_SECRET.length < 32 || !env.EDGE_URL ||
      !env.SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")
    ) return fail(503, "Public submissions are closed.");
    try {
      const endpoint = new URL(env.EDGE_URL);
      if (
        endpoint.protocol !== "https:" || endpoint.username || endpoint.password
      ) return fail(503, "Secure Edge endpoint is not configured.");
    } catch {
      return fail(503, "Secure Edge endpoint is not configured.");
    }
    if (!origin || !allowed.includes(origin)) {
      return fail(403, "Origin is not allowed.");
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": env.TEST_ACCESS_REQUIRED === "true"
            ? "content-type, x-ava-test-access"
            : "content-type",
        },
      });
    }
    if (request.method !== "POST") return fail(405, "POST required.");
    if (env.TEST_ACCESS_REQUIRED === "true") {
      if (!env.TEST_ACCESS_SECRET || env.TEST_ACCESS_SECRET.length < 32) {
        return fail(503, "Private acceptance access is not configured.");
      }
      if (
        !equal(request.headers.get("x-ava-test-access"), env.TEST_ACCESS_SECRET)
      ) return fail(403, "Private acceptance access required.");
    }
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return fail(415, "JSON required.");
    }
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip) return fail(503, "Trusted network identity missing.");
    try {
      const reader = request.body?.getReader();
      if (!reader) return fail(400, "Body required.");
      let size = 0;
      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 24000) {
          await reader.cancel();
          return fail(413, "Request is too large.");
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes),
        stamp = String(Date.now());
      const upstream = await fetch(env.EDGE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": env.SUPABASE_PUBLISHABLE_KEY,
          "Origin": origin,
          "x-ava-ip": ip,
          "x-ava-timestamp": stamp,
          "x-ava-signature": await hmac(
            env.GATEWAY_HMAC_SECRET,
            `${stamp}\n${ip}\n${raw}`,
          ),
        },
        body: raw,
        signal: AbortSignal.timeout(20000),
        redirect: "error",
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    } catch {
      return fail(503, "Intake gateway unavailable. No success was confirmed.");
    }
  },
};
