// Browser tests never use the project's real URL/key or write to a remote service.
import { spawn } from "node:child_process";
const live = process.argv[2] === "live";
const child = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js",
  "--host",
  "127.0.0.1",
  "--port",
  live ? "5205" : "5204",
  "--strictPort",
], {
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_DATA_MODE: live ? "live" : "demo",
    VITE_SUPABASE_URL: "https://ava-test.invalid",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_TEST_PLACEHOLDER_ONLY",
    VITE_PUBLIC_SUBMISSIONS_ENABLED: live ? "true" : "false",
    VITE_TURNSTILE_SITE_KEY: "TEST_SITE_KEY",
    VITE_SUBMISSION_ENDPOINT: "https://intake-test.invalid",
  },
});
process.on("SIGTERM", () => child.kill());
process.on("SIGINT", () => child.kill());
child.on("exit", (code) => process.exit(code ?? 0));
