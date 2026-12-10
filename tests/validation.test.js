import test from "node:test";
import assert from "node:assert/strict";
import {
  localInstant,
  publicUrl,
  validateCorrection,
  validateEvent,
} from "../supabase/functions/_shared/validation.js";
import {
  actionStatus,
  normalizeRecord,
  recordDate,
} from "../src/services/records.js";
import { filterRecords } from "../src/filters.js";
import { correctionInput, eventInput } from "./fixtures.js";

test("server validation normalizes times and accepts optional end", () => {
  const valid = validateEvent(eventInput);
  assert.equal(valid.start_datetime, "2027-02-15T23:00:00Z");
  assert.equal(valid.longitude, null);
  assert.equal(
    validateEvent({ ...eventInput, end_local: null }).end_datetime,
    null,
  );
  assert.equal(
    localInstant("2027-07-01T18:00", "America/New_York"),
    "2027-07-01T22:00:00Z",
  );
});
test("reject administrator injection, malformed fields, URLs, lengths, coordinates and times", () => {
  for (
    const update of [
      { moderation_status: "approved" },
      { published_event_id: "x" },
      { source_type: "curated" },
      { title: "x".repeat(161) },
      { description: "x".repeat(4001) },
      { official_url: "javascript:alert(1)" },
      { official_url: "https://user:pass@example.org/" },
      { official_url: "http://127.0.0.1/" },
      { longitude: 181, latitude: 40 },
      { longitude: 40, latitude: null },
      { city: "Fake location" },
      { start_local: "invalid" },
      { start_local: "2027-02-30T12:00" },
      { end_local: "2027-01-01T00:00" },
      { timezone: "Imaginary/Zone" },
      { publicly_announced: false },
      { public_venue_confirmed: false },
      { format: "Private" },
    ]
  ) assert.throws(() => validateEvent({ ...eventInput, ...update }));
  for (const time of ["2027-03-14T02:30", "2027-11-07T01:30"]) {
    assert.throws(() => localInstant(time, "America/New_York"));
  }
  assert.throws(() => validateEvent({ ...eventInput, format: "In person" }));
  assert.throws(() => publicUrl("data:text/html,hello"));
  assert.throws(() =>
    validateCorrection({ ...correctionInput, status: "resolved" })
  );
  assert.throws(() =>
    validateCorrection({ ...correctionInput, description: "short" })
  );
  assert.equal(
    validateCorrection(correctionInput).issue_type,
    "incorrect_information",
  );
});
test("cancelled, ongoing, ended, missing-end and event-local date semantics", () => {
  const now = new Date("2027-02-16T00:00:00Z");
  const r = { ...validateEvent(eventInput), kind: "action" };
  assert.equal(
    actionStatus({ ...r, event_status: "cancelled" }, now),
    "cancelled",
  );
  assert.equal(
    actionStatus({ ...r, end_datetime: "2027-02-16T01:00:00Z" }, now),
    "ongoing",
  );
  assert.equal(actionStatus({ ...r, end_datetime: null }, now), "past");
  assert.equal(actionStatus(r, now), "past");
  assert.equal(actionStatus(r, new Date("2027-02-15T22:00:00Z")), "upcoming");
  assert.equal(
    recordDate({ ...r, start_datetime: "2027-02-16T01:00:00Z" }),
    "2027-02-15",
  );
  assert.equal(
    normalizeRecord(
      { ...r, format: "Online", longitude: 100, latitude: 20 },
      "action",
    ).coordinates,
    null,
  );
  assert.equal(
    filterRecords(
      [r],
      { mode: "both", timing: "ongoing", format: "Online" },
      new Date("2027-02-15T23:30:00Z"),
    ).length,
    1,
  );
});
