import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filterRecords } from "../src/filters.js";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../public/data/${name}.json`, import.meta.url)),
  );
const incidents = read("incidents"),
  online = read("online-actions"),
  events = [...read("in-person-actions"), ...online];
const records = [
  ...incidents.map((r) => ({ ...r, kind: "memory" })),
  ...events.map((r) => ({ ...r, kind: "action" })),
];
const base = { mode: "both", timing: "all" };
test("mode, keyword, type and inclusive calendar date filters", () => {
  assert.equal(filterRecords(records, { ...base, mode: "memory" }).length, 4);
  assert.equal(
    filterRecords(records, { ...base, search: "NEW YORK" }).length,
    2,
  );
  assert.equal(filterRecords(records, { ...base, type: "Petition" }).length, 1);
  assert.equal(
    filterRecords(records, { ...base, from: "2021-05-12", to: "2021-05-12" })
      .length,
    1,
  );
});
test("past and upcoming affect actions only", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  assert.equal(
    filterRecords(records, { ...base, timing: "past" }, now).length,
    6,
  );
  assert.equal(
    filterRecords(records, { ...base, mode: "action", timing: "upcoming" }, now)
      .length,
    6,
  );
});
test("fictional data is separate, safe and referentially valid", () => {
  assert.equal(new Set(records.map((r) => r.id)).size, records.length);
  for (const r of records) assert.equal(r.record_origin, "fictional_demo");
  for (const r of online) assert.equal(r.coordinates, null);
  for (const r of incidents) assert.deepEqual(r.source_urls, []);
  for (const r of events) {
    assert.equal(r.official_url, null);
    assert.ok(new Date(r.end_datetime) > new Date(r.start_datetime));
    for (const id of r.related_incident_ids) {
      assert.ok(incidents.some((i) => i.id === id));
    }
  }
});
