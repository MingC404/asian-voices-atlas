// Standalone disposable data script. No network, URLs/keys, or persistent database.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { eventInput } from "../tests/fixtures.js";
import { validateEvent } from "../supabase/functions/_shared/validation.js";
const db = new PGlite();
try {
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon,authenticated,service_role;",
  );
  await db.exec(
    readFileSync(
      new URL(
        "../supabase/migrations/202612090001_community.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const data = {
    ...validateEvent(eventInput),
    source_type: "test",
    dedupe_hash: "0".repeat(64),
  };
  const keys = Object.keys(data);
  await db.query(
    `insert into event_submissions(${keys.join(",")}) values(${
      keys.map((_, i) => "$" + (i + 1)).join(",")
    })`,
    Object.values(data),
  );
  console.log(
    "Created one explicitly TEST pending submission in disposable local PostgreSQL. Nothing was published or sent remotely.",
  );
} finally {
  await db.close();
  console.log("Cleanup complete: in-memory database discarded.");
}
