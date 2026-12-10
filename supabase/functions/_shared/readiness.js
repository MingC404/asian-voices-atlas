// Server-only, read-only readiness probe. Never return/log a key, JWT payload or row.
export function serverKeyKind(key) {
  if (!key) return "missing";
  if (key.startsWith("sb_secret_")) return "secret";
  try {
    const part = key.split(".")[1];
    const payload = JSON.parse(
      atob(part.replaceAll("-", "+").replaceAll("_", "/")),
    );
    if (payload.role === "service_role") return "legacy_service_role";
  } catch { /* Unknown key types stay unsupported. */ }
  return "unsupported";
}
export async function checkReadiness(env, createClient) {
  const kind = serverKeyKind(env("AVA_SERVER_KEY"));
  const report = {
    event: "ava_readiness",
    server_key_kind: kind,
    private_read: "not_checked",
    write_test: "not_performed",
  };
  if (
    !["secret", "legacy_service_role"].includes(kind) || !env("SUPABASE_URL")
  ) return report;
  try {
    const db = createClient(env("SUPABASE_URL"), env("AVA_SERVER_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const result = await db.from("event_submissions").select("submission_id", {
      head: true,
    }).limit(0).abortSignal(AbortSignal.timeout(10000));
    report.private_read = !result.error ? "ok" : "failed";
    if (result.error) {
      report.error_code = String(result.error.code || "unknown").slice(0, 30);
    }
  } catch {
    report.private_read = "failed";
  }
  return report;
}
