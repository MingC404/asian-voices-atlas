export const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, "0"))
    .join("");
export async function digest(value) {
  return hex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
}
export async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)),
  );
}
export function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return difference === 0;
}
export async function gatewayIdentity(
  headers,
  rawBody,
  secret,
  now = Date.now(),
) {
  const ip = headers.get("x-ava-ip") || "",
    stamp = headers.get("x-ava-timestamp") || "",
    signature = headers.get("x-ava-signature") || "";
  if (
    !ip || ip.length > 64 || !/^\d{13}$/.test(stamp) ||
    Math.abs(now - Number(stamp)) > 60000 || !secret || secret.length < 32
  ) return null;
  const expected = await hmac(secret, `${stamp}\n${ip}\n${rawBody}`);
  return equal(signature, expected) ? ip : null;
}
export function intakeMode(env) {
  const mode = env("SUBMISSION_MODE") || "disabled";
  if (mode === "protected_test") {
    return env("DEV_SUBMISSION_TOKEN")?.length >= 32 &&
        env("RATE_LIMIT_HASH_SECRET")?.length >= 32
      ? "protected_test"
      : "disabled";
  }
  if (mode !== "public" || env("PUBLIC_SUBMISSIONS_ENABLED") !== "true") {
    return "disabled";
  }
  return [
      "TURNSTILE_SECRET_KEY",
      "TURNSTILE_HOSTNAMES",
      "GATEWAY_HMAC_SECRET",
      "RATE_LIMIT_HASH_SECRET",
      "ALLOWED_ORIGINS",
    ].every((k) => env(k)) &&
      env("GATEWAY_HMAC_SECRET").length >= 32 &&
      env("RATE_LIMIT_HASH_SECRET").length >= 32
    ? "public"
    : "disabled";
}
