import editorialTranslations from "../i18n/record-translations.js";
import { zonedParts } from "../../supabase/functions/_shared/timezone.js";
export function normalizeRecord(row, kind) {
  row = { ...row };
  for (
    const [key, pairs] of Object.entries(editorialTranslations[row.id] || {})
  ) {
    if (!row[key + "_zh"]) {
      const match = pairs.find((p) => p.source === row[key]);
      if (match) row[key + "_zh"] = match.target;
    }
  }
  return {
    ...row,
    kind,
    coordinates:
      row.format === "Online" || row.longitude == null || row.latitude == null
        ? null
        : [row.longitude, row.latitude],
    related_incident_ids: row.related_incident_id
      ? [row.related_incident_id]
      : [],
    record_origin: row.source_type === "community_submission"
      ? "community_submitted"
      : "curated",
  };
}
export function actionStatus(record, now = new Date()) {
  if (record.event_status === "cancelled") return "cancelled";
  if (record.event_status === "completed") return "past";
  if (record.time_precision === "day" && record.start_date) {
    const today = recordDate({
      start_datetime: now.toISOString(),
      timezone: record.timezone,
    });
    return record.start_date < today
      ? "past"
      : record.start_date > today
      ? "upcoming"
      : "unknown";
  }
  const start = new Date(record.start_datetime).getTime();
  if (!Number.isFinite(start)) return "unknown";
  if (start > now.getTime()) return "upcoming";
  // Without an end, never invent a duration or keep an event ongoing forever.
  const end = record.end_datetime
    ? new Date(record.end_datetime).getTime()
    : start;
  return Number.isFinite(end) && end > now.getTime() ? "ongoing" : "past";
}
export function recordDate(record) {
  if (record.date) return record.date;
  if (record.date_text) return record.date_text;
  if (record.start_date) return record.start_date;
  if (!record.start_datetime) return "";
  const stable = zonedParts(record.start_datetime, record.timezone);
  if (stable) return stable.local.toISOString().slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: record.timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(record.start_datetime));
    const values = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    return record.start_datetime.slice(0, 10);
  }
}

export function displayDate(
  record,
  language = globalThis.document?.documentElement.lang || "en",
) {
  const value = recordDate(record), zh = language === "zh";
  if (!value) return zh ? "日期尚未确定" : "Date not established";
  if (/^\d{4}$/.test(value)) return zh ? `${value}年` : value;
  if (/^\d{4}-\d{2}$/.test(value)) {
    return new Intl.DateTimeFormat(zh ? "zh-CN" : "en-US", {
      year: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${value}-01T12:00:00Z`));
  }
  return new Intl.DateTimeFormat(zh ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
}
export function displayEventTime(
  record,
  language = globalThis.document?.documentElement.lang || "en",
) {
  if (record.time_precision === "day") {
    return displayDate(record, language) +
      (language === "zh" ? " · 未确定具体时间" : " · Time not established");
  }
  const locale = language === "zh" ? "zh-CN" : "en-US";
  try {
    const stable = zonedParts(record.start_datetime, record.timezone);
    if (stable) {
      const format = (instant) => {
        const p = zonedParts(instant, record.timezone),
          sign = p.offset >= 0 ? "+" : "−",
          n = Math.abs(p.offset) / 60;
        return new Intl.DateTimeFormat(locale, {
          timeZone: "UTC",
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(p.local) +
          ` UTC${sign}${String(Math.floor(n / 60)).padStart(2, "0")}:${
            String(n % 60).padStart(2, "0")
          }`;
      };
      return format(record.start_datetime) +
        (record.end_datetime ? " – " + format(record.end_datetime) : " · " +
          (language === "zh" ? "未提供结束时间" : "End time not provided")) +
        " · " + record.timezone;
    }
    const formatter = new Intl.DateTimeFormat(locale, {
      timeZone: record.timezone,
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
    return formatter.format(new Date(record.start_datetime)) +
      (record.end_datetime
        ? " – " + formatter.format(new Date(record.end_datetime))
        : ` · ${
          language === "zh" ? "未提供结束时间" : "End time not provided"
        }`);
  } catch {
    return displayDate(record, language);
  }
}
export function dateInterval(record) {
  const date = recordDate(record);
  if (!date) return null;
  if (/^\d{4}$/.test(date)) return [date + "-01-01", date + "-12-31"];
  if (/^\d{4}-\d{2}$/.test(date)) {
    const [year, month] = date.split("-").map(Number);
    return [
      date + "-01",
      date + "-" + new Date(Date.UTC(year, month, 0)).getUTCDate(),
    ];
  }
  return [date.slice(0, 10), date.slice(0, 10)];
}
