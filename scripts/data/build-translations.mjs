import fs from "node:fs";
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8")),
  baseline = read("data/staging/phase5_public_snapshot.json"),
  zh = read("data/curated/editorial_zh.json"),
  updates = read("data/curated/editorial_zh_updates.json"),
  out = {};
const add = (r, targets) => {
  if (!targets) return;
  out[r.id] ??= {};
  for (const [key, target] of Object.entries(targets)) {
    if (r[key] == null) continue;
    out[r.id][key] ??= [];
    if (!out[r.id][key].some((v) => v.source === r[key])) {
      out[r.id][key].push({ source: r[key], target });
    }
  }
};
for (const r of [...baseline.incidents, ...baseline.events]) add(r, zh[r.id]);
for (const item of read("data/curated/phase5_memory_updates.json")) {
  add(item.payload, { ...zh[item.payload.id], ...updates[item.payload.id] });
}
const march = baseline.events.find((r) =>
  r.id === "3a31238b-a419-5281-be81-120d6261a651"
);
add(march, { public_location: "Cadman Plaza 与布鲁克林大桥，公共游行路线。" });
add({
  ...march,
  public_location:
    "Cadman Plaza Park: public activity reference point, not participant locations or the full march route",
}, updates[march.id]);
fs.writeFileSync(
  "src/i18n/record-translations.js",
  "// Generated editorial translations matched to exact source text.\nexport default " +
    JSON.stringify(out, null, 2) + ";\n",
);
console.log(JSON.stringify({ translatedRecords: Object.keys(out).length }));
