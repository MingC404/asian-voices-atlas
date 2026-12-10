import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { validateEvent } from "../supabase/functions/_shared/validation.js";
import { eventInput } from "./fixtures.js";

test("migration executes; SQL privileges, RLS, approval atomicity and rate limits", async () => {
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
    const event = validateEvent(eventInput);
    const { publicly_announced, public_venue_confirmed, ...official } = event;
    async function insert(table, row, returning) {
      const keys = Object.keys(row);
      return (await db.query(
        `insert into public.${table}(${keys.join(",")}) values(${
          keys.map((_, i) => "$" + (i + 1)).join(",")
        }) returning ${returning}`,
        Object.values(row),
      )).rows[0][returning];
    }
    const published = await insert("events", {
      ...official,
      publication_status: "published",
      last_verified: new Date().toISOString(),
    }, "id");
    await insert("incidents", {
      title: "TEST verified record in disposable database only",
      description: "TEST only, no real historical claims.",
      date: "2026-01-01",
      city: "TEST city",
      state: "TEST state",
      location_precision: "city",
      incident_type: "TEST category",
      source_urls: ["https://example.org/test-source"],
      publication_status: "published",
      last_verified: new Date().toISOString(),
    }, "id");
    await insert("incidents", {
      title: "TEST draft",
      description: "TEST only",
      date: "2026-01-01",
      city: "TEST city",
      state: "TEST state",
      location_precision: "city",
      incident_type: "TEST category",
    }, "id");
    await insert("events", { ...official, title: "TEST unpublished" }, "id");
    await insert("events", {
      ...official,
      title: "TEST hidden",
      source_type: "test",
      publication_status: "published",
      last_verified: new Date().toISOString(),
    }, "id");
    const submission = await insert("event_submissions", {
      ...event,
      dedupe_hash: "a".repeat(64),
    }, "submission_id");
    const report = await insert("correction_reports", {
      record_id: published,
      record_type: "event",
      issue_type: "other",
      description: "TEST isolated report only",
      dedupe_hash: "b".repeat(64),
    }, "report_id");
    assert.ok(report);
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role}`);
      assert.equal(
        (await db.query("select count(*)::int as n from public.events")).rows[0]
          .n,
        1,
      );
      assert.equal(
        (await db.query("select count(*)::int as n from public.incidents"))
          .rows[0].n,
        1,
      );
      for (
        const sql of [
          "select * from public.event_submissions",
          "select * from public.correction_reports",
          "insert into public.events default values",
          "update public.events set title='hacked'",
          "delete from public.events",
          "insert into public.incidents default values",
          "update public.incidents set title='hacked'",
          "delete from public.incidents",
          `select public.review_event_submission('${submission}','approve','malicious')`,
          "select public.consume_intake_limit(repeat('a',64),'event',null)",
        ]
      ) await assert.rejects(db.exec(sql));
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    await assert.rejects(
      db.query("select public.review_event_submission($1,$2,$3)", [
        submission,
        "approve",
        "not allowed",
      ]),
    );
    await db.exec("reset role");
    const approve = () =>
      db.query("select public.review_event_submission($1,$2,$3) as id", [
        submission,
        "approve",
        "TEST: source and public venue reviewed in isolated database",
      ]);
    await assert.rejects(
      db.query("select public.review_event_submission($1,$2,$3)", [
        submission,
        null,
        "decision missing",
      ]),
    );
    const first = (await approve()).rows[0].id;
    assert.ok(first);
    assert.equal((await approve()).rows[0].id, first);
    assert.equal(
      (await db.query(
        "select count(*)::int as n from public.events where id=$1",
        [first],
      )).rows[0].n,
      1,
    );
    const reviewed = (await db.query(
      "select * from public.event_submissions where submission_id=$1",
      [submission],
    )).rows[0];
    assert.equal(reviewed.moderation_status, "approved");
    assert.equal(reviewed.published_event_id, first);
    assert.ok(reviewed.reviewed_at);
    const rejected = await insert("event_submissions", {
      ...event,
      dedupe_hash: "c".repeat(64),
    }, "submission_id");
    await db.query("select public.review_event_submission($1,$2,$3)", [
      rejected,
      "reject",
      "TEST rejected",
    ]);
    await assert.rejects(
      db.query("select public.review_event_submission($1,$2,$3)", [
        rejected,
        "approve",
        "cannot approve rejected",
      ]),
    );
    const testing = await insert("event_submissions", {
      ...event,
      source_type: "test",
      dedupe_hash: "d".repeat(64),
    }, "submission_id");
    await assert.rejects(
      db.query("select public.review_event_submission($1,$2,$3)", [
        testing,
        "approve",
        "test cannot publish",
      ]),
    );
    // Simulate failure after events INSERT; entire function call must roll back.
    const rollback = await insert("event_submissions", {
      ...event,
      dedupe_hash: "e".repeat(64),
    }, "submission_id");
    await db.exec(
      "create function ava_private.test_fail() returns trigger language plpgsql as $$ begin raise exception 'TEST forced update failure'; end $$; create trigger test_fail before update on public.event_submissions for each row execute function ava_private.test_fail();",
    );
    const before =
      (await db.query("select count(*)::int as n from public.events")).rows[0]
        .n;
    await assert.rejects(
      db.query("select public.review_event_submission($1,$2,$3)", [
        rollback,
        "approve",
        "must roll back",
      ]),
    );
    assert.equal(
      (await db.query("select count(*)::int as n from public.events")).rows[0]
        .n,
      before,
    );
    await db.exec("drop trigger test_fail on public.event_submissions");
    await db.exec("set role service_role");
    const rate = async (actor, token = null) =>
      (await db.query("select public.consume_intake_limit($1,$2,$3) as ok", [
        actor,
        "event",
        token,
      ])).rows[0].ok;
    assert.equal(await rate("f".repeat(64), "1".repeat(64)), true);
    assert.equal(await rate("f".repeat(64), "1".repeat(64)), false);
    for (let i = 0; i < 4; i++) assert.equal(await rate("f".repeat(64)), true);
    assert.equal(await rate("f".repeat(64)), false);
    await db.exec("reset role");
    assert.equal(
      (await db.query(
        "select count(*)::int as n from pg_tables where schemaname in ('public','ava_private') and rowsecurity",
      )).rows[0].n,
      6,
    );
  } finally {
    await db.close();
  }
});
