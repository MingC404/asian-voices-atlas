import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import {
  actionStatus,
  dateInterval,
  displayDate,
  displayEventTime,
} from "../src/services/records.js";
import { filterRecords } from "../src/filters.js";
const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");
async function database() {
  const db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;",
  );
  await db.exec(read("supabase/migrations/202612090001_community.sql"));
  return db;
}

test("partial dates retain precision and date filters use overlap without inventing a day", () => {
  const year = {
    kind: "memory",
    date: null,
    date_text: "1913",
    date_precision: "year",
  };
  assert.equal(displayDate(year, "en"), "1913");
  assert.equal(displayDate(year, "zh"), "1913年");
  assert.equal(displayDate({ date_text: "1885-09" }, "en"), "September 1885");
  assert.deepEqual(dateInterval(year), ["1913-01-01", "1913-12-31"]);
  assert.equal(
    filterRecords([year], {
      mode: "both",
      from: "1913-06-01",
      to: "1913-07-01",
    }).length,
    1,
  );
  assert.equal(
    filterRecords([year], { mode: "both", from: "1914-01-01" }).length,
    0,
  );
  assert.equal(
    filterRecords([{ kind: "memory" }], { mode: "both", from: "1800-01-01" })
      .length,
    0,
  );
  const action = {
    time_precision: "day",
    start_date: "2026-12-07",
    timezone: "America/New_York",
  };
  assert.equal(actionStatus(action, new Date("2026-12-09T12:00:00Z")), "past");
  assert.equal(
    actionStatus(action, new Date("2026-12-07T12:00:00Z")),
    "unknown",
  );
  assert.match(displayEventTime(action, "en"), /Time not established/);
  assert.match(
    displayEventTime({
      start_datetime: "2020-10-25T00:00:00Z",
      timezone: "America/Los_Angeles",
    }, "en"),
    /Oct 24/,
  );
});
test("extended migration + reviewed draft import are executable, repeatable and private", async () => {
  const db = await database();
  try {
    await db.exec(
      read("supabase/migrations/202612090002_archive_metadata.sql"),
    );
    const sql = read("data/curated/import_review_drafts.sql");
    await db.exec(sql);
    await db.exec(sql);
    const incidents = JSON.parse(
      read("data/curated/incidents_review_drafts.json"),
    );
    const events = JSON.parse(read("data/curated/events_review_drafts.json"));
    assert.equal(
      (await db.query("select count(*)::int as n from incidents")).rows[0].n,
      incidents.length,
    );
    assert.equal(
      (await db.query("select count(*)::int as n from events")).rows[0].n,
      events.length,
    );
    const partial = (await db.query(
      "select date,date_text from incidents where date_precision='year'",
    )).rows[0];
    assert.equal(partial.date, null);
    assert.equal(partial.date_text, "1913");
    const day = (await db.query(
      "select start_datetime,end_datetime,start_date::text from events where time_precision='day'",
    )).rows[0];
    assert.equal(day.start_datetime, null);
    assert.equal(day.end_datetime, null);
    assert.equal(day.start_date, "2026-12-07");
    await db.exec("set role anon");
    assert.equal(
      (await db.query("select count(*)::int as n from incidents")).rows[0].n,
      0,
    );
    assert.equal(
      (await db.query("select count(*)::int as n from events")).rows[0].n,
      0,
    );
    await assert.rejects(db.exec("select * from event_submissions"));
    await assert.rejects(db.exec("insert into events default values"));
    await db.exec("reset role");
    const id = incidents[0].id;
    await db.query(
      "update incidents set title='TEST existing editorial override',publication_status='published' where id=$1",
      [id],
    );
    await db.exec(sql);
    assert.equal(
      (await db.query(
        "select title,publication_status from incidents where id=$1",
        [id],
      )).rows[0].title,
      "TEST existing editorial override",
    );
    assert.equal(
      (await db.query("select publication_status from incidents where id=$1", [
        id,
      ])).rows[0].publication_status,
      "published",
    );
    await assert.rejects(
      db.query(
        "update incidents set date='1913-01-01' where date_precision='year'",
      ),
    );
  } finally {
    await db.close();
  }
});
test("legacy import uses the current schema, excludes uncertain dates/times, and is repeatable", async () => {
  const db = await database();
  try {
    const sql = read("data/curated/import_legacy_day_drafts.sql");
    await db.exec(sql);
    await db.exec(sql);
    assert.equal(
      (await db.query("select count(*)::int as n from incidents")).rows[0].n,
      15,
    );
    assert.equal(
      (await db.query("select count(*)::int as n from events")).rows[0].n,
      1,
    );
    assert.equal(
      (await db.query(
        "select count(*)::int as n from incidents where publication_status<>'draft'",
      )).rows[0].n,
      0,
    );
  } finally {
    await db.close();
  }
});
test("research artifacts keep official statistics, cases and withheld candidates separate", () => {
  const quality = JSON.parse(read("data/curated/quality_report.json"));
  assert.equal(quality.historical, 10);
  assert.equal(quality.recent, 6);
  assert.equal(quality.human_approved_for_publication, 0);
  assert.equal(quality.held_actions.length, 1);
  for (const r of JSON.parse(read("data/curated/events_review_drafts.json"))) {
    assert.equal(r.format, "Online");
    assert.equal(r.longitude, null);
    assert.equal(r.latitude, null);
    assert.equal(r.publication_status, "draft");
  }
  const sql = read("data/curated/import_review_drafts.sql");
  assert.doesNotMatch(sql, /update\s+public\.|delete\s+from|truncate\s/i);
  const source = JSON.parse(read("data/curated/source_catalog.json"));
  assert.equal(source.length, 10);
  assert.ok(
    source.every((r) =>
      r.verified_on && r.license_restrictions && r.access_status
    ),
  );
});
