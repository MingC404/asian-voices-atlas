import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { validateEvent } from "../supabase/functions/_shared/validation.js";
import { displayEventTime } from "../src/services/records.js";
import { uniqueCount } from "../src/counters.js";
import worker from "../infrastructure/intake-worker.js";
import { eventInput } from "./fixtures.js";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("current Canadian timezone, DST gaps, unique counts and private contact validation", () => {
  const r = validateEvent({
    ...eventInput,
    start_local: "2026-12-12T15:00",
    end_local: "2026-12-12T17:00",
    timezone: "America/Vancouver",
    organizer_contact: "review@example.org",
    submitter_contact: "+1 (212) 555-0100",
  });
  assert.equal(r.start_datetime, "2026-12-12T22:00:00Z");
  assert.match(displayEventTime(r, "en"), /3:00 PM.*UTC−07:00/);
  for (const value of ["2027-03-14T02:30", "2027-11-07T01:30"]) {
    assert.throws(
      () =>
        validateEvent({ ...eventInput, start_local: value, end_local: null }),
      /time|Time/,
    );
  }
  for (
    const c of ["javascript:alert(1)", "x".repeat(241), "a\nb@example.org"]
  ) assert.throws(() => validateEvent({ ...eventInput, organizer_contact: c }));
  assert.equal(
    uniqueCount([{ id: "a", kind: "action", coordinates: null }, {
      id: "a",
      kind: "action",
    }, { id: "b", kind: "memory" }], "action"),
    1,
  );
});
test("temporary Worker access gate fails closed before forwarding", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({});
  });
  const env = {
    PUBLIC_SUBMISSIONS_ENABLED: "true",
    TEST_ACCESS_REQUIRED: "true",
    TEST_ACCESS_SECRET: "TEST_ONLY_".repeat(5),
    ALLOWED_ORIGINS: "https://example.org",
    EDGE_URL: "https://edge.example.org",
    GATEWAY_HMAC_SECRET: "TEST_GATE_".repeat(5),
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_TEST_ONLY",
  };
  const req = () =>
    new Request("https://worker.example.org", {
      method: "POST",
      headers: {
        Origin: "https://example.org",
        "Content-Type": "application/json",
        "CF-Connecting-IP": "203.0.113.1",
      },
      body: "{}",
    });
  assert.equal((await worker.fetch(req(), env)).status, 403);
  assert.equal(calls, 0);
  const accepted = req();
  accepted.headers.set("x-ava-test-access", env.TEST_ACCESS_SECRET);
  assert.equal((await worker.fetch(accepted, env)).status, 200);
  assert.equal(calls, 1);
});
test("migration 005, contact privacy and curated batches execute in isolated PostgreSQL", async () => {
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
      ]
    ) await db.exec(read("supabase/migrations/" + name));
    const snapshot = JSON.parse(
      read("data/staging/phase5_public_snapshot.json"),
    );
    async function insert(table, row, field = "id") {
      const keys = Object.keys(row);
      return (await db.query(
        `insert into public.${table}(${keys.join(",")}) values(${
          keys.map((_, i) => "$" + (i + 1)).join(",")
        }) returning ${field}`,
        Object.values(row),
      )).rows[0][field];
    }
    for (const r of snapshot.incidents) await insert("incidents", r);
    for (const r of snapshot.events) await insert("events", r);
    const release=read('supabase/release/phase6_release.sql');
    await assert.rejects(()=>db.exec(release.replace(/commit;\s*$/,'select 1/0; commit;')),/division by zero/);
    await db.exec('rollback');
    assert.equal((await db.query("select count(*)::int n from information_schema.columns where table_name='event_submissions' and column_name='organizer_contact'")).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int n from public.events')).rows[0].n,3);
    await db.exec(read('supabase/release/phase6_release.sql'));
    await db.exec(read("data/curated/phase6_memory_updates.sql"));
    await db.exec(read("data/curated/phase6_memory_updates.sql"));
    await db.exec(read("data/curated/phase5_action_reference.sql"));
    await db.exec(read("data/curated/phase6_actions_publish.sql"));
    await db.exec(read("data/curated/phase6_actions_publish.sql"));
    assert.equal(
      (await db.query("select count(*)::int n from public.events")).rows[0].n,
      3+JSON.parse(read("data/curated/phase6_actions_publish.json")).length,
    );
    const liang = (await db.query(
      "select latitude,longitude,location_precision from public.incidents where id='851dbddc-4e04-5d7a-b30c-8a9fb90da899'",
    )).rows[0];
    assert.deepEqual(liang, {
      latitude: 40.640914,
      longitude: -73.994304,
      location_precision: "site",
    });
    assert.equal(
      (await db.query(
        "select count(*)::int n from ava_private.data_update_history where record_type='incident'",
      )).rows[0].n,
      4,
    );
    const uid = "11111111-1111-4111-8111-111111111111";
    await db.query("insert into auth.users(id)values($1)", [uid]);
    await db.query(
      "insert into ava_private.staff_roles(user_id,role)values($1,'owner')",
      [uid],
    );
    const event = validateEvent({
      ...eventInput,
      organizer_contact: "private-review@example.org",
      submitter_contact: "+1 (212) 555-0100",
    });
    await db.exec("set role service_role");
    const sid = await insert("event_submissions", {
      ...event,
      dedupe_hash: "c".repeat(64),
    }, "submission_id");
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      uid,
    ]);
    await db.exec("set role authenticated");
    let pending =
      (await db.query("select public.admin_list('submissions') as r")).rows[0]
        .r[0];
    assert.equal(pending.organizer_contact, event.organizer_contact);
    await db.query(
      "select public.admin_edit('submissions',$1,$2,'TEST private correction',$3)",
      [
        sid,
        { organizer_contact: "new-private@example.org" },
        pending.updated_at,
      ],
    );
    pending =
      (await db.query("select public.admin_list('submissions') as r")).rows[0]
        .r[0];
    const args = [sid, "approve", "TEST local review", pending.updated_at];
    const id =
      (await db.query("select public.admin_review($1,$2,$3,$4) id", args))
        .rows[0].id;
    assert.equal(
      (await db.query("select public.admin_review($1,$2,$3,$4) id", args))
        .rows[0].id,
      id,
    );
    await db.exec("reset role");
    const existing=JSON.parse(read('data/curated/phase6_actions_publish.json')).find(r=>r.official_url==='https://luma.com/vosfhzft');
    const reuse=validateEvent({...eventInput,title:existing.title,action_type:existing.action_type,format:existing.format,start_local:'2026-12-12T10:30',end_local:'2026-12-12T13:00',timezone:existing.timezone,city:existing.city,state:existing.state,public_location:existing.public_location,organizer:existing.organizer,official_url:existing.official_url});
    const reuseId=await insert('event_submissions',{...reuse,dedupe_hash:'d'.repeat(64)},'submission_id');
    const version=(await db.query('select updated_at from public.event_submissions where submission_id=$1',[reuseId])).rows[0].updated_at;
    await db.exec('set role authenticated');
    assert.equal((await db.query('select public.admin_review($1,$2,$3,$4) id',[reuseId,'approve','TEST reuse existing verified event',version])).rows[0].id,existing.id);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int n from public.events')).rows[0].n,4+JSON.parse(read('data/curated/phase6_actions_publish.json')).length);
    const audit = JSON.stringify(
      (await db.query(
        "select before_record,after_record from ava_private.audit_log",
      )).rows,
    );
    assert.ok(
      !audit.includes("private@example.org") &&
        !audit.includes("organizer_contact") && !audit.includes("555-0100"),
    );
    const editor = "22222222-2222-4222-8222-222222222222";
    await db.query("insert into auth.users(id)values($1)", [editor]);
    await db.query(
      "insert into ava_private.staff_roles(user_id,role)values($1,'data_editor')",
      [editor],
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      editor,
    ]);
    await db.exec("set role authenticated");
    assert.deepEqual(
      (await db.query("select public.admin_list('audit') r")).rows[0].r,
      [],
    );
    await assert.rejects(
      () => db.query("select public.admin_list('submissions')"),
      /permission/i,
    );
    await db.exec("reset role");
    await db.exec("set role anon");
    const publicRow =
      (await db.query("select to_jsonb(e) r from public.events e where id=$1", [
        id,
      ])).rows[0].r;
    assert.ok(!JSON.stringify(publicRow).includes("contact"));
    await assert.rejects(
      () => db.exec("select * from public.event_submissions"),
      /permission/i,
    );
    await assert.rejects(
      () => db.query("select public.admin_review($1,$2,$3,$4) id", args),
      /permission/i,
    );
  } finally {
    await db.close();
  }
});
