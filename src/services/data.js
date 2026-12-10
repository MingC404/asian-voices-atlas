import { createClient } from "@supabase/supabase-js";
import { normalizeRecord } from "./records";
import {
  normalizeProjectUrl,
  publishedFields,
  readFailureMessage,
} from "./supabase-config.js";

export const dataMode = import.meta.env.VITE_DATA_MODE || "demo";
const url = import.meta.env.VITE_SUPABASE_URL || "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
export const submissionsEnabled = dataMode === "live" &&
  import.meta.env.VITE_PUBLIC_SUBMISSIONS_ENABLED === "true" &&
  !!import.meta.env.VITE_TURNSTILE_SITE_KEY &&
  !!import.meta.env.VITE_SUBMISSION_ENDPOINT;
let client;
function liveClient() {
  if (dataMode !== "live") throw new Error("Invalid data mode configuration.");
  if (!url || !key.startsWith("sb_publishable_")) {
    throw new Error(
      "Live mode requires a project URL and a browser-safe Publishable Key.",
    );
  }
  return client ??= createClient(normalizeProjectUrl(url), key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: init?.signal
            ? AbortSignal.any([init.signal, AbortSignal.timeout(15000)])
            : AbortSignal.timeout(15000),
        }),
    },
  });
}
async function readDemo(name) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`);
  if (!response.ok) {
    throw new Error(
      "Demonstration records could not be loaded. Please reload.",
    );
  }
  return response.json();
}
async function published(table, fields, kind) {
  const db = liveClient(), rows = [];
  try {
    for (let offset = 0;; offset += 500) {
      const result = await db.schema("public").from(table).select(fields).eq(
        "publication_status",
        "published",
      ).neq("source_type", "test").order("id").range(offset, offset + 499)
        .abortSignal(AbortSignal.timeout(12000));
      if (result.error) {
        throw Object.assign(new Error("Database read failed"), {
          code: result.error.code,
          status: result.status,
        });
      }
      if (!Array.isArray(result.data)) throw new Error("Invalid row response");
      rows.push(...result.data.map((row) => normalizeRecord(row, kind)));
      if (result.data.length < 500) break;
    }
  } catch (error) {
    throw new Error(readFailureMessage(table, error));
  }
  // The Phase 2 schema remains usable before the optional Phase 3 migration.
  // Fetch extensions only when records exist; only missing-column errors permit a legacy fallback.
  if (rows.length) {
    const extra = table === "incidents"
      ? "id,date_precision,date_text,source_names"
      : "id,time_precision,start_date,source_urls,source_names";
    const byId = new Map();
    for (let offset = 0;; offset += 500) {
      const result = await db.schema("public").from(table).select(extra).eq(
        "publication_status",
        "published",
      ).neq("source_type", "test").order("id").range(offset, offset + 499)
        .abortSignal(AbortSignal.timeout(12000));
      if (result.error) {
        if (result.error.code === "42703") break;
        throw new Error(
          readFailureMessage(table, {
            code: result.error.code,
            status: result.status,
          }),
        );
      }
      for (const r of result.data) byId.set(r.id, r);
      if (result.data.length < 500) break;
    }
    rows.forEach((r) => Object.assign(r, byId.get(r.id) || {}));
  }
  if (rows.length) {
    const extra = table === "incidents"
      ? "id,location_source_url,location_note,location_note_zh"
      : "id,country,location_precision,location_source_url,location_note,location_note_zh";
    for (let offset = 0;; offset += 500) {
      const result = await db.schema("public").from(table).select(extra).eq(
        "publication_status",
        "published",
      ).neq("source_type", "test").order("id").range(offset, offset + 499)
        .abortSignal(AbortSignal.timeout(12000));
      if (result.error) {
        if (result.error.code === "42703") break;
        throw new Error(
          readFailureMessage(table, {
            code: result.error.code,
            status: result.status,
          }),
        );
      }
      const byId = new Map(result.data.map((r) => [r.id, r]));
      rows.forEach((r) => Object.assign(r, byId.get(r.id) || {}));
      if (result.data.length < 500) break;
    }
  }
  return rows.map((row) => normalizeRecord(row, kind));
}
export function fetchPublishedIncidents() {
  return dataMode === "demo"
    ? readDemo("incidents")
    : published("incidents", publishedFields.incidents, "memory");
}
export async function fetchPublishedEvents() {
  return dataMode === "demo"
    ? (await Promise.all([
      readDemo("in-person-actions"),
      readDemo("online-actions"),
    ])).flat()
    : published("events", publishedFields.events, "action");
}
async function submit(kind, payload, token) {
  if (!submissionsEnabled) {
    throw new Error(
      "Public submissions are closed. Preview is available; nothing has been saved.",
    );
  }
  const endpoint = new URL(import.meta.env.VITE_SUBMISSION_ENDPOINT);
  if (
    endpoint.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(endpoint.hostname)
  ) throw new Error("Submission endpoint must use HTTPS.");
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, payload, turnstile_token: token }),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error(
      "Submission connection failed. No success was confirmed. Please check before retrying.",
    );
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Invalid server response. No success was confirmed.");
  }
  if (!response.ok) {
    throw new Error(
      typeof result.error === "string"
        ? result.error
        : "Submission failed. No success was confirmed.",
    );
  }
  if (
    response.status !== 201 || result.status !== "pending" ||
    typeof result.id !== "string" ||
    !(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      result.id,
    )) || result.test
  ) {
    throw new Error(
      "Unexpected submission confirmation. No public submission success was confirmed.",
    );
  }
  return result;
}
export const submitEventForModeration = (payload, token) =>
  submit("event", payload, token);
export const submitCorrectionReport = (payload, token) =>
  submit("correction", payload, token);
