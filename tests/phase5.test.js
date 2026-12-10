import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import {
  checkReadiness,
  serverKeyKind,
} from "../supabase/functions/_shared/readiness.js";
import acceptanceWorker from "../infrastructure/acceptance-worker.js";
import { normalizeRecord } from "../src/services/records.js";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("editorial translations do not overwrite changed source text or manually supplied translations", () => {
  const base =
    JSON.parse(read("data/staging/phase5_public_snapshot.json")).incidents[0];
  const normalized = normalizeRecord(base, "memory");
  assert.ok(normalized.title_zh);
  assert.equal(
    normalizeRecord({ ...base, title: "TEST changed wording" }, "memory")
      .title_zh,
    null,
  );
  assert.equal(
    normalizeRecord({ ...base, title_zh: "TEST manual translation" }, "memory")
      .title_zh,
    "TEST manual translation",
  );
});
test("private acceptance entry requires a server credential independently of Origin", async () => {
  const request = () =>
    new Request("https://example.invalid", {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:5210",
        "Content-Type": "application/json",
      },
      body: "{}",
    });
  assert.equal((await acceptanceWorker.fetch(request(), {})).status, 503);
  const env = {
    TEST_ACCESS_SECRET: "TEST_ONLY_".repeat(5),
    ALLOWED_ORIGINS: "http://127.0.0.1:5210",
  };
  assert.equal((await acceptanceWorker.fetch(request(), env)).status, 403);
  const allowed = request();
  allowed.headers.set("x-ava-test-access", env.TEST_ACCESS_SECRET);
  assert.equal((await acceptanceWorker.fetch(allowed, env)).status, 503); // Next gate still closed.
});
test("server readiness identifies safe server key types without returning credentials or performing writes", async () => {
  assert.equal(serverKeyKind("sb_secret_TEST_ONLY"), "secret");
  assert.equal(serverKeyKind("sb_publishable_TEST_ONLY"), "unsupported");
  assert.equal(
    serverKeyKind(
      "header." + btoa(JSON.stringify({ role: "service_role" })) + ".signature",
    ),
    "legacy_service_role",
  );
  let called = 0;
  const client = () => ({
    from(table) {
      assert.equal(table, "event_submissions");
      return {
        select(field, options) {
          assert.deepEqual(options, { head: true });
          return {
            limit(n) {
              assert.equal(n, 0);
              return {
                abortSignal() {
                  called++;
                  return Promise.resolve({ error: null });
                },
              };
            },
          };
        },
      };
    },
  });
  const report = await checkReadiness(
    (k) =>
      k === "AVA_SERVER_KEY"
        ? "sb_secret_TEST_ONLY"
        : k === "SUPABASE_URL"
        ? "https://example.invalid"
        : "",
    client,
  );
  assert.equal(report.private_read, "ok");
  assert.equal(called, 1);
  assert.ok(!JSON.stringify(report).includes("TEST_ONLY"));
  assert.equal(report.write_test, "not_performed");
});
test("incremental Memory batch is repeatable, private, audited and protects manual/concurrent changes", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;",
    );
    for (
      const name of [
        "202612090001_community.sql",
        "202612090002_archive_metadata.sql",
        "202612090003_admin.sql",
        "202612090004_memory_import.sql",
      ]
    ) await db.exec(read("supabase/migrations/" + name));
    const all = JSON.parse(read("data/curated/phase5_memory_updates.json")),
      first = structuredClone(all[0]);
    delete first.expected;
    const result =
      (await db.query("select * from public.import_verified_memory($1,$2)", [
        "TEST-batch",
        [first],
      ])).rows;
    assert.equal(result[0].result, "inserted");
    assert.equal(
      (await db.query("select * from public.import_verified_memory($1,$2)", [
        "TEST-repeat",
        [first],
      ])).rows[0].result,
      "unchanged",
    );
    const next = structuredClone(first);
    next.payload.description += " TEST verified revision";
    assert.equal(
      (await db.query("select * from public.import_verified_memory($1,$2)", [
        "TEST-update",
        [next],
      ])).rows[0].result,
      "updated",
    );
    await db.query(
      "update public.incidents set title='TEST human edit' where id=$1",
      [first.payload.id],
    );
    assert.match(
      (await db.query("select * from public.import_verified_memory($1,$2)", [
        "TEST-conflict",
        [next],
      ])).rows[0].result,
      /conflict/,
    );
    assert.equal(
      (await db.query(
        "select count(*)::int n from ava_private.data_update_history",
      )).rows[0].n,
      2,
    );
    await db.exec("set role authenticated");
    await assert.rejects(
      () =>
        db.query("select * from public.import_verified_memory($1,$2)", [
          "TEST-unauthorized",
          [first],
        ]),
      /permission/,
    );
    await assert.rejects(
      () => db.exec("select * from ava_private.data_update_history"),
      /permission/,
    );
    await db.exec("reset role");
    const id = "3a31238b-a419-5281-be81-120d6261a651",
      snapshot = JSON.parse(read("data/staging/phase5_public_snapshot.json")),
      event = snapshot.events.find((r) => r.id === id);
    const keys = Object.keys(event);
    await db.query(
      `insert into public.incidents(id,title,description,date,city,state,location_precision,incident_type)values($1,'TEST background','TEST','2026-01-01','TEST','NY','city','TEST') on conflict do nothing`,
      [event.related_incident_id],
    );
    await db.query(
      `insert into public.events(${keys.join(",")})values(${
        keys.map((_, i) => "$" + (i + 1)).join(",")
      })`,
      Object.values(event),
    );
    await db.exec(read("data/curated/phase5_action_reference.sql"));
    await db.exec(read("data/curated/phase5_action_reference.sql"));
    const point = (await db.query(
      "select latitude,longitude from public.events where id=$1",
      [id],
    )).rows[0];
    assert.ok(point.latitude > 40.69 && point.latitude < 40.71);
    assert.ok(point.longitude < -73.98);
    assert.equal(
      (await db.query(
        "select count(*)::int n from ava_private.data_update_history where record_type='event'",
      )).rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});
