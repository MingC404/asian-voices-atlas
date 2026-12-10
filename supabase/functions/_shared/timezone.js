import rules from "./tz-transitions.js";
export function zoneOffset(zone, epochMs) {
  const t = epochMs / 1000, table = rules.zones[zone];
  if (!table || t < rules.from || t >= rules.until) return null;
  let value = table[0][1];
  for (const [at, offset] of table) {
    if (at > t) break;
    value = offset;
  }
  return value;
}
export function ianaLocalInstant(value, zone) {
  const table = rules.zones[zone];
  if (!table) return null;
  const naive = Date.parse(value + "Z");
  if (!Number.isFinite(naive)) return null;
  if (naive < rules.from * 1000 || naive >= rules.until * 1000) return null;
  const candidates = [...new Set(table.map((p) => p[1]))].map((offset) =>
    naive - offset * 1000
  ).filter((epoch) => zoneOffset(zone, epoch) === (naive - epoch) / 1000);
  if (candidates.length !== 1) {
    throw Error("Invalid or ambiguous IANA local time");
  }
  return new Date(candidates[0]).toISOString().replace(".000Z", "Z");
}
export function zonedParts(instant, zone) {
  const offset = zoneOffset(zone, new Date(instant).getTime());
  if (offset === null) return null;
  return {
    local: new Date(new Date(instant).getTime() + offset * 1000),
    offset,
  };
}
