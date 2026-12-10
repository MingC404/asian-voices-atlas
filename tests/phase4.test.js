import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { aggregateStatistics } from "../src/statistics.js";
import { filterRecords } from "../src/filters.js";
import { eventInput } from "./fixtures.js";
import { validateEvent } from "../supabase/functions/_shared/validation.js";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("official precinct join, distinct counts, zero versus missing and month/year filters", () => {
  const data = JSON.parse(read("public/data/statistics/nyc.json")),
    geo = JSON.parse(read("public/data/statistics/precincts.geojson"));
  assert.equal(geo.features.length, 78);
  assert.equal(aggregateStatistics(data, geo).total, 381);
  assert.deepEqual(data.manifest.unmatched_precincts, []);
  const missing = aggregateStatistics(data, geo, { year: "2017" });
  assert.equal(missing.total, 0);
  assert.ok(missing.geo.features.every((f) => f.properties.missing));
  const year = aggregateStatistics(data, geo, { year: "2021" });
  assert.equal(year.total, 134);
  assert.ok(
    year.geo.features.some((f) =>
      f.properties.count === 0 && !f.properties.missing
    ),
  );
  assert.equal(
    aggregateStatistics(data, geo, { year: "2020", yearend: "2021" }).total,
    163,
  );
  assert.equal(
    aggregateStatistics(data, geo, { from: "2021-01-15", to: "2021-01-16" })
      .total,
    aggregateStatistics(data, geo, { from: "2021-01-01", to: "2021-01-31" })
      .total,
  );
  const r = {
    kind: "memory",
    title: "TEST",
    date_text: "1913",
    date_precision: "year",
  };
  assert.equal(filterRecords([r], { mode: "memory", year: "1914" }).length, 0);
  assert.equal(filterRecords([r], { mode: "memory", year: "1913" }).length, 1);
});
test("staff RPC authorization, role revocation, approval atomicity, patches and private immutable audit", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
    );
    for (
      const file of [
        "202612090001_community.sql",
        "202612090002_archive_metadata.sql",
        "202612090003_admin.sql",
      ]
    ) await db.exec(read("supabase/migrations/" + file));
    const ids = [
      "00000000-0000-0000-0000-000000000001",
      "00000000-0000-0000-0000-000000000002",
      "00000000-0000-0000-0000-000000000003",
      "00000000-0000-0000-0000-000000000004",
    ];
    for (const id of ids) {
      await db.query("insert into auth.users values($1)", [id]);
    }
    await db.query(
      "insert into ava_private.staff_roles(user_id,role) values($1,'owner'),($2,'moderator'),($3,'data_editor')",
      ids.slice(0, 3),
    );
    const event = validateEvent(eventInput), keys = Object.keys(event);
    const s = (await db.query(
      `insert into public.event_submissions(${
        keys.join(",")
      },dedupe_hash) values(${keys.map((_, i) => "$" + (i + 1)).join(",")},'${
        "a".repeat(64)
      }') returning *`,
      Object.values(event),
    )).rows[0];
    async function as(index) {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        ids[index],
      ]);
      await db.exec("set role authenticated");
    }
    async function review(decision = "approve", version = s.updated_at) {
      return db.query("select public.admin_review($1,$2,$3,$4) as id", [
        s.submission_id,
        decision,
        "TEST review",
        version,
      ]);
    }
    await as(3);
    await assert.rejects(
      () => db.query("select public.admin_list('submissions')"),
      /permission/i,
    );
    await assert.rejects(() => review(), /permission/i);
    await as(2);
    await assert.rejects(() => review(), /permission/i);
    await as(1);
    await assert.rejects(
      () =>
        db.query("select public.admin_set_role($1,$2,$3)", [
          ids[1],
          "owner",
          "self promote",
        ]),
      /permission/i,
    );
    await assert.rejects(
      () =>
        db.query(
          "select public.review_event_submission($1,'approve','bypass')",
          [s.submission_id],
        ),
      /permission/i,
    );
    await assert.rejects(
      () =>
        db.query("select public.admin_edit('submissions',$1,$2,'TEST',$3)", [
          s.submission_id,
          { moderation_status: "approved" },
          s.updated_at,
        ]),
      /Disallowed/,
    );
    await assert.rejects(
      () =>
        db.query("select public.admin_edit('submissions',$1,$2,'TEST',$3)", [
          s.submission_id,
          { official_url: "javascript:alert(1)" },
          s.updated_at,
        ]),
      /Invalid source/,
    );
    await review("hold");
    const held =
      (await db.query("select public.admin_list('submissions') as rows"))
        .rows[0].rows[0];
    assert.equal(held.moderation_status, "held");
    const approved = (await review("approve", held.updated_at)).rows[0].id;
    assert.equal((await review()).rows[0].id, approved);
    const official =
      (await db.query("select public.admin_list('events') as rows")).rows[0]
        .rows[0];
    await db.query(
      "select public.admin_edit('events',$1,$2,'TEST cancel',$3)",
      [approved, { event_status: "cancelled" }, official.updated_at],
    );
    await assert.rejects(
      () =>
        db.query("select public.admin_edit('events',$1,$2,'TEST stale',$3)", [
          approved,
          { title: "TEST stale overwrite" },
          "1970-01-01T00:00:00Z",
        ]),
      /changed/i,
    );
    assert.equal(
      (await db.query("select public.admin_list('events') as rows")).rows[0]
        .rows[0].title,
      event.title,
    );
    assert.equal(
      (await db.query("select public.admin_list('events') as rows")).rows[0]
        .rows[0].event_status,
      "cancelled",
    );
    await assert.rejects(
      () => db.exec("delete from ava_private.audit_log"),
      /permission/i,
    );
    await assert.rejects(
      () => db.exec("select * from public.event_submissions"),
      /permission/i,
    );
    await as(0);
    await db.query("select public.admin_set_role($1,null,$2)", [
      ids[1],
      "TEST revoke",
    ]);
    await assert.rejects(
      () =>
        db.query("select public.admin_set_role($1,null,$2)", [
          ids[0],
          "last owner",
        ]),
      /last Owner/,
    );
    await as(1);
    await assert.rejects(() => review(), /permission/i);
    await db.exec("reset role");
    assert.equal(
      (await db.query("select count(*)::int as n from public.events")).rows[0]
        .n,
      1,
    );
    assert.equal(
      (await db.query("select count(*)::int as n from ava_private.audit_log"))
        .rows[0].n,
      4,
    );
    await db.exec("set role anon");
    await assert.rejects(
      () => db.exec("select public.admin_identity()"),
      /permission/i,
    );
  } finally {
    await db.close();
  }
});
test("explicit publication SQL executes twice and preserves existing published or edited rows", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;",
    );
    for (
      const file of [
        "202612090001_community.sql",
        "202612090002_archive_metadata.sql",
      ]
    ) await db.exec(read("supabase/migrations/" + file));
    const sql = read("data/curated/phase4_publish_selected.sql");
    await db.exec(sql);
    await db.exec(sql);
    assert.equal(
      (await db.query(
        "select count(*)::int n from public.incidents where publication_status='published'",
      )).rows[0].n,
      14,
    );
    assert.equal(
      (await db.query(
        "select count(*)::int n from public.events where publication_status='published'",
      )).rows[0].n,
      3,
    );
    const row =
      (await db.query("select id from public.incidents limit 1")).rows[0];
    await db.query(
      "update public.incidents set title='TEST manual revision',publication_status='draft' where id=$1",
      [row.id],
    );
    await db.exec(sql);
    assert.equal(
      (await db.query(
        "select title,publication_status from public.incidents where id=$1",
        [row.id],
      )).rows[0].publication_status,
      "draft",
    );
    assert.equal(
      (await db.query("select title from public.incidents where id=$1", [
        row.id,
      ])).rows[0].title,
      "TEST manual revision",
    );
  } finally {
    await db.close();
  }
});
