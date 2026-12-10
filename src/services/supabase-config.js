// createClient expects the project URL, not the /rest/v1 Data API URL.
export function normalizeProjectUrl(value) {
  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error(
      "Supabase project URL is invalid. Use the HTTPS project root URL.",
    );
  }
  if (
    parsed.username || parsed.password || parsed.search || parsed.hash ||
    (parsed.protocol !== "https:" &&
      !(parsed.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(parsed.hostname)))
  ) {
    throw new Error(
      "Supabase project URL must use HTTPS without credentials, query parameters or fragments.",
    );
  }
  if (!["/", "/rest/v1", "/rest/v1/"].includes(parsed.pathname)) {
    throw new Error(
      "Supabase project URL must be the project root, not an API or Dashboard route.",
    );
  }
  return parsed.origin;
}

export const publishedFields = {
  incidents:
    "id,title,title_zh,description,description_zh,date,city,state,longitude,latitude,location_precision,incident_type,bias_status,legal_status,source_urls,last_verified,source_type",
  events:
    "id,title,title_zh,description,description_zh,action_type,format,start_datetime,end_datetime,timezone,city,state,public_location,longitude,latitude,organizer,official_url,related_incident_id,event_status,source_type,last_verified",
};

export function readFailureMessage(table, error) {
  // Report structured diagnostics only; never echo arbitrary server text, URLs or keys.
  const code = /^[A-Z0-9_]{1,24}$/.test(error?.code || "") ? error.code : "";
  const status = Number.isInteger(error?.status) && error.status >= 400 &&
      error.status <= 599
    ? `HTTP ${error.status}`
    : "";
  const diagnostic = [status, code].filter(Boolean).join(" / ");
  return `Live ${table} could not be loaded.${
    diagnostic ? ` (${diagnostic})` : ""
  } Check the connection and database migration. Demo data has not been substituted.`;
}
