import { Temporal } from "@js-temporal/polyfill";
import { ianaLocalInstant } from "./timezone.js";

export class ValidationError extends Error {}
const fail = (message) => {
  throw new ValidationError(message);
};
const types = [
  "March",
  "Rally",
  "Vigil",
  "Memorial",
  "Petition",
  "Fundraiser",
  "Community Forum",
  "Other",
];
export function text(value, name, max, min = 1) {
  if (
    typeof value !== "string" || value.trim().length < min ||
    value.trim().length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)
  ) fail(`${name}: expected ${min}–${max} characters.`);
  return value.trim();
}
export function publicUrl(value, name = "Official URL") {
  const v = text(value, name, 1000);
  let url;
  try {
    url = new URL(v);
  } catch {
    fail(`${name}: invalid URL.`);
  }
  if (
    !["http:", "https:"].includes(url.protocol) || url.username ||
    url.password || !url.hostname.includes(".") ||
    url.hostname === "localhost" ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
      url.hostname,
    ) || url.hostname.startsWith("[")
  ) fail(`${name}: use a public HTTP(S) URL without credentials.`);
  // No server-side URL fetch: avoids SSRF; announcement ownership is reviewed by an administrator.
  return url.href;
}
function allowed(obj, keys) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    fail("Expected an object.");
  }
  for (const key of Object.keys(obj)) {
    if (!keys.includes(key)) fail(`Unsupported field: ${key}`);
  }
}
export function localInstant(value, timezone) {
  if (
    typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
  ) fail("Use a local date and time.");
  try {
    Temporal.PlainDateTime.from(value);
    const stable = ianaLocalInstant(value, timezone);
    if (stable) return stable;
    return Temporal.PlainDateTime.from(value).toZonedDateTime(timezone, {
      disambiguation: "reject",
    }).toInstant().toString();
  } catch {
    fail(
      "Invalid timezone or local time (including a DST gap or ambiguous hour).",
    );
  }
}
export function validateEvent(input) {
  allowed(input, [
    "title",
    "action_type",
    "format",
    "start_local",
    "end_local",
    "timezone",
    "city",
    "state",
    "public_location",
    "longitude",
    "latitude",
    "organizer",
    "organizer_contact",
    "submitter_contact",
    "description",
    "official_url",
    "related_incident_id",
    "publicly_announced",
    "public_venue_confirmed",
  ]);
  if (!types.includes(input.action_type)) fail("Invalid event type.");
  if (!["In person", "Online", "Hybrid"].includes(input.format)) {
    fail("Invalid format.");
  }
  if (
    input.publicly_announced !== true || input.public_venue_confirmed !== true
  ) fail("Confirm public announcement and public venue/privacy requirements.");
  const timezone = text(input.timezone, "Timezone", 80);
  // Reject numeric offsets: store named IANA zones so future local dates have DST context.
  if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+)*$/.test(timezone)) {
    fail("Use an IANA timezone name.");
  }
  const start = localInstant(input.start_local, timezone);
  const end = input.end_local ? localInstant(input.end_local, timezone) : null;
  if (end && Temporal.Instant.compare(end, start) <= 0) {
    fail("End time must be after start time.");
  }
  const online = input.format === "Online";
  const longitude = input.longitude ?? null, latitude = input.latitude ?? null;
  if ((longitude === null) !== (latitude === null)) {
    fail("Provide both coordinates or neither.");
  }
  if (
    longitude !== null &&
    (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90)
  ) fail("Coordinates are out of range.");
  if (
    online &&
    (longitude !== null || input.city || input.state || input.public_location)
  ) fail("Online events must not have geographic locations.");
  let related = input.related_incident_id || null;
  if (
    related &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      related,
    )
  ) fail("Invalid related incident ID.");
  const contacts = {};
  for (const key of ["organizer_contact", "submitter_contact"]) {
    if (input[key] == null || input[key] === "") continue;
    const value = text(input[key], key, 240);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      phone = /^\+?[0-9 ().xext-]+$/i.test(value) &&
        (value.match(/\d/g) || []).length >= 7;
    if (!email && !phone) {
      if (!/^https?:\/\//.test(value)) {
        fail(key + ": use an email, phone number or public contact URL.");
      }
      publicUrl(value, key);
    }
    contacts[key] = value;
  }
  return {
    title: text(input.title, "Title", 160),
    action_type: input.action_type,
    format: input.format,
    start_datetime: start,
    end_datetime: end,
    timezone,
    city: online ? null : text(input.city, "City", 100),
    state: online ? null : text(input.state, "State", 50),
    public_location: online
      ? null
      : text(input.public_location, "Public venue", 240),
    longitude,
    latitude,
    organizer: text(input.organizer, "Organizer", 160),
    ...contacts,
    description: text(input.description, "Description", 4000),
    official_url: publicUrl(input.official_url),
    related_incident_id: related,
    publicly_announced: true,
    public_venue_confirmed: true,
  };
}
export function validateCorrection(input) {
  allowed(input, [
    "record_id",
    "record_type",
    "issue_type",
    "description",
    "source_url",
  ]);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.record_id || "",
    )
  ) fail("Invalid record ID.");
  if (
    !["incident", "event"].includes(input.record_type) ||
    !["incorrect_information", "cancelled", "privacy", "unsafe", "other"]
      .includes(input.issue_type)
  ) fail("Invalid report type.");
  return {
    record_id: input.record_id,
    record_type: input.record_type,
    issue_type: input.issue_type,
    description: text(input.description, "Description", 2000, 10),
    source_url: input.source_url
      ? publicUrl(input.source_url, "Source URL")
      : null,
  };
}
