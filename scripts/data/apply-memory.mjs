// Explicitly opt-in CLI wrapper. Default is dry-run; no implicit schema migration.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const args = process.argv.slice(2),
  apply = args.includes("--apply"),
  project = args.find((v) => v.startsWith("--project="))?.slice(10);
const sql = "data/curated/phase5_memory_update.sql",
  quality = JSON.parse(
    fs.readFileSync("data/curated/phase5_memory_update.quality.json", "utf8"),
  );
if (!project || !/^[a-z0-9]{20}$/.test(project)) {
  throw Error("Supply --project=PROJECT_REF explicitly.");
}
console.log(JSON.stringify({
  mode: apply ? "explicit_apply" : "dry_run",
  project,
  sql,
  accepted: quality.accepted,
  exceptions: quality.exceptions.length,
  setup:
    "Migration 004 must already be installed; this wrapper never runs migrations.",
}));
if (!apply) process.exit(0);
if (quality.exceptions.length) {
  throw Error("Resolve the exception report before applying this batch.");
}
if (
  args.find((v) => v.startsWith("--confirm-project="))?.slice(18) !== project
) {
  throw Error(
    "Explicit --confirm-project=PROJECT_REF required for remote writes.",
  );
}
const command = "npx --yes supabase db query --remote=" + project + " --file " +
  sql + " --yes";
const result = spawnSync(command, { shell: true, stdio: "inherit" });
process.exit(result.status ?? 1);
