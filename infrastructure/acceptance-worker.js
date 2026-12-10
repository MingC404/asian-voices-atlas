// Optional isolated acceptance entry. Never use as the production entry.
// A real access credential is required before the normal HMAC + Turnstile pipeline.
import intake from "./intake-worker.js";
import { equal } from "../supabase/functions/_shared/security.js";
export default {
  async fetch(request, env) {
    const origins = (env.ALLOWED_ORIGINS || "").split(",").map((v) => v.trim());
    const origin = request.headers.get("Origin");
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      ...(origins.includes(origin)
        ? { "Access-Control-Allow-Origin": origin }
        : {}),
    };
    if (!env.TEST_ACCESS_SECRET || env.TEST_ACCESS_SECRET.length < 32) {
      return new Response(
        JSON.stringify({ error: "Acceptance access is not configured." }),
        { status: 503, headers },
      );
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "content-type, x-ava-test-access",
        },
      });
    }
    if (
      !equal(request.headers.get("x-ava-test-access"), env.TEST_ACCESS_SECRET)
    ) {
      return new Response(
        JSON.stringify({ error: "Private acceptance access required." }),
        { status: 403, headers },
      );
    }
    return intake.fetch(request, env);
  },
};
