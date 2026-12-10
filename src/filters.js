import { actionStatus, dateInterval } from "./services/records.js";
export function filterRecords(records, filters, now = new Date()) {
  const query = (filters.search || "").trim().toLowerCase();
  return records.filter((r) => {
    if (filters.mode !== "both" && r.kind !== filters.mode) return false;
    if (
      query &&
      ![
        r.title,
        r.title_zh,
        r.city,
        r.state,
        r.description,
        r.description_zh,
        r.organizer,
        r.action_type,
        r.incident_type,
        r.bias_status,
        r.legal_status,
        ...(r.source_names || []),
      ].filter(Boolean).join(" ").toLowerCase().includes(query)
    ) return false;
    if (filters.type && (r.action_type || r.incident_type) !== filters.type) {
      return false;
    }
    if (filters.format && r.kind === "action" && r.format !== filters.format) {
      return false;
    }
    const interval = dateInterval(r);
    if (
      (filters.year || filters.yearend) &&
      (!interval || (filters.year && interval[1] < filters.year + "-01-01") ||
        ((filters.yearend || filters.year) &&
          interval[0] > (filters.yearend || filters.year) + "-12-31"))
    ) return false;
    if (
      (filters.from || filters.to) &&
      (!interval || (filters.from && interval[1] < filters.from) ||
        (filters.to && interval[0] > filters.to))
    ) return false;
    if (r.kind === "action" && filters.timing && filters.timing !== "all") {
      if (
        filters.timing === "active"
          ? !["upcoming", "ongoing"].includes(actionStatus(r, now))
          : actionStatus(r, now) !== filters.timing
      ) return false;
    }
    return true;
  });
}
