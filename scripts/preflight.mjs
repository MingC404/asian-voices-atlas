// Read-only publication preflight. Never prints matching credential values.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const root = process.cwd(), issues = [], large = [];
const files = execFileSync("git", [
  "ls-files",
  "--cached",
  "--others",
  "--exclude-standard",
  "-z",
], { encoding: "utf8" }).split("\0").filter(Boolean);
for (const file of files) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
  const size = fs.statSync(file).size;
  if (size > 5_000_000) large.push({ file, bytes: size });
  if (size > 12_000_000) continue;
  const content = fs.readFileSync(file, "utf8");
  if (
    /sb_secret_[A-Za-z0-9_-]{20,}|sbp_[A-Za-z0-9_-]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/
      .test(content)
  ) {
    issues.push({
      file,
      reason: "Potential privileged credential; value withheld",
    });
  }
  if (
    /(?:^|\n)VITE_[A-Z_]*(?:SECRET|SERVICE_ROLE|PASSWORD)\s*=\s*\S/m.test(
      content,
    )
  ) {
    issues.push({
      file,
      reason: "Backend credential configured as frontend variable",
    });
  }
}
const bootstrap = fs.readFileSync("supabase/bootstrap_owner.sql", "utf8");
if (
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(
    bootstrap,
  )
) {
  issues.push({
    file: "supabase/bootstrap_owner.sql",
    reason: "Replace concrete account UUID before publication",
  });
}
let history = [];
try {
  history = execFileSync("git", ["rev-list", "--all"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim().split("\n").map((v) => v.trim()).filter((v) =>
    /^[0-9a-f]{40,64}$/.test(v)
  );
} catch {}
for (const commit of history) {
  const names = execFileSync("git", ["ls-tree", "-r", "--name-only", commit], {
    encoding: "utf8",
  }).trim().split("\n").filter(Boolean);
  for (const file of names) {
    const content = execFileSync("git", ["show", commit + ":" + file], {
      encoding: "utf8",
      maxBuffer: 15_000_000,
    });
    if (/sb_secret_[A-Za-z0-9_-]{20,}|sbp_[A-Za-z0-9_-]{30,}/.test(content)) {
      issues.push({
        file,
        commit: commit.slice(0, 8),
        reason: "Potential historic credential; value withheld",
      });
    }
  }
}
let ignored = false;
try {
  execFileSync("git", ["check-ignore", ".env.local"], { stdio: "pipe" });
  ignored = true;
} catch {}
if (!ignored) issues.push({ file: ".env.local", reason: "Not ignored" });
console.log(JSON.stringify(
  {
    repositoryRoot: root,
    inspectedCandidateFiles: files.length,
    historyCommits: history.length,
    envLocalIgnored: ignored,
    bootstrapPlaceholder: bootstrap.includes("REPLACE_WITH_AUTH_USER_UUID"),
    largeFilesOver5MB: large,
    issues,
  },
  null,
  2,
));
if (issues.length) process.exitCode = 1;
