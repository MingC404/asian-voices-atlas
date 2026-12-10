import {
  actionStatus,
  displayDate,
  displayEventTime,
} from "./services/records";
import { currentLanguage, t, valueLabel } from "./i18n/ui";
import translations from "./i18n/record-translations.js";
export function element(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}
export const localized = (r, key) =>
  currentLanguage() !== "zh"
    ? r[key]
    : r[`${key}_zh`] || (translations[r.id]?.[key]?.find((pair) =>
      pair.source === r[key]
    )?.target) || r[key];
const origin = (r) =>
  t(
    r.record_origin === "fictional_demo"
      ? "demoRecord"
      : r.record_origin === "community_submitted"
      ? "community"
      : "curated",
  );
export function renderResults(container, records, selected, onSelect) {
  const before = [...container.children].map((el) => el.dataset.id).join("|");
  container.replaceChildren();
  if (!records.length) container.append(element("p", t("empty"), "empty"));
  for (const r of records) {
    const button = element("button", "", "record");
    button.type = "button";
    button.dataset.id = r.id;
    button.setAttribute("aria-pressed", String(r.id === selected));
    button.classList.toggle("selected", r.id === selected);
    button.append(
      element(
        "span",
        `${r.kind === "memory" ? "● " + t("memory") : "● " + t("action")}${
          r.record_origin === "fictional_demo" ? " · " + t("demoRecord") : ""
        }`,
        `eyebrow ${r.kind}`,
      ),
      element("h3", localized(r, "title")),
      element(
        "span",
        `${displayDate(r)} · ${
          r.format === "Online"
            ? t("online")
            : [r.city, r.state].filter(Boolean).join(", ")
        }${r.kind === "action" ? " · " + valueLabel(actionStatus(r)) : ""}`,
        "meta",
      ),
    );
    button.onclick = () => onSelect(r.id);
    container.append(button);
  }
  if (before !== records.map((r) => r.id).join("|")) container.scrollTop = 0;
  const selectedRow = container.querySelector(".selected");
  if (selectedRow && container.clientHeight) {
    const row = selectedRow.getBoundingClientRect(),
      list = container.getBoundingClientRect();
    if (row.top < list.top) container.scrollTop += row.top - list.top;
    else if (row.bottom > list.bottom) {
      container.scrollTop += row.bottom - list.bottom;
    }
  }
}
export function renderDetails(
  container,
  r,
  onClose,
  onReport,
  { records = [], onRelated, reportsEnabled = false } = {},
) {
  container.replaceChildren();
  container.hidden = !r;
  if (!r) return;
  const toolbar = element("div", "", "detail-toolbar"),
    back = element("button", "×", "close-details");
  back.type = "button";
  back.textContent = "×";
  back.setAttribute("aria-label", t("close"));
  back.onclick = onClose;
  toolbar.append(back);
  const title = element("h2", localized(r, "title"));
  title.id = "detail-title";
  const summary = element("div", "", "detail-summary");
  summary.append(
    element("p", r.kind === "memory" ? displayDate(r) : displayEventTime(r), "detail-date"),
    element("p", r.format === "Online" ? t("online") :
      [localized(r, "public_location"), r.city, r.state].filter(Boolean).join(" · "), "detail-place"),
  );
  container.append(
    toolbar,
    element("p", origin(r), "eyebrow"),
    title,
    summary,
    element("p", localized(r, "description"), "detail-description"),
  );
  if (
    currentLanguage() === "zh" &&
    (r.title_zh || r.description_zh || translations[r.id])
  ) {
    container.append(element("small", t("machineTranslation")));
  }
  const dl = element("dl", "");
  const add = (key, value) =>
    dl.append(element("dt", t(key)), element("dd", value || t("unknown")));
  if (r.location_note) {
    container.append(element(
      "p",
      currentLanguage() === "zh"
        ? r.location_note_zh || r.location_note
        : r.location_note,
      "muted",
    ));
  }
  if (r.kind === "memory") {
    if (r.incident_type === "Institutional exclusion") {
      container.append(element(
        "p",
        currentLanguage() === "zh"
          ? "政策制定参考位置，不代表具体伤害发生地点。"
          : "Policy reference location, not a specific site of harm.",
        "muted",
      ));
    }
    add("precision", valueLabel(r.location_precision));
    add("type", valueLabel(r.incident_type));
    add("bias", localized(r, "bias_status"));
    add("legal", localized(r, "legal_status"));
  } else {
    if (r.location_precision) {
      add("precision", valueLabel(r.location_precision));
    }
    add("timing", valueLabel(actionStatus(r)));
    add("format", valueLabel(r.format));
    add("organizer", r.organizer);
  }
  add(
    "verified",
    r.last_verified
      ? displayDate({ date: r.last_verified.slice(0, 10) })
      : t("unknown"),
  );
  container.append(dl, element("h3", t("sources")));
  const urls = [
    ...(r.source_urls?.length
      ? r.source_urls
      : (r.kind === "memory" ? [] : [r.official_url])),
  ];
  if (r.location_source_url && !urls.includes(r.location_source_url)) {
    urls.push(r.location_source_url);
  }
  const sources = element("div", "", "detail-sources");
  let count = 0;
  urls.forEach((url, i) => {
    let parsed;
    try {
      parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) return;
    } catch {
      return;
    }
    const link = element("a", r.source_names?.[i] || parsed.hostname);
    link.href = parsed.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    sources.append(link);
    count++;
  });
  if (!count) sources.append(element("p", t("noSources")));
  container.append(sources);
  container.append(
    element("h3", t(r.kind === "memory" ? "relatedActions" : "relatedMemory")),
  );
  const related = records.filter((other) =>
    r.kind === "memory"
      ? other.kind === "action" &&
        (other.related_incident_id === r.id ||
          other.related_incident_ids?.includes(r.id))
      : other.kind === "memory" &&
        (r.related_incident_id === other.id ||
          r.related_incident_ids?.includes(other.id))
  );
  if (!related.length) container.append(element("p", t("noRelated")));
  for (const other of related) {
    const button = element(
      "button",
      localized(other, "title"),
      "related-record",
    );
    button.type = "button";
    button.onclick = () => onRelated?.(other.id);
    container.append(button);
  }
  if (onReport && r.record_origin !== "fictional_demo") {
    const report = element(
      "button",
      t(reportsEnabled ? "report" : "reportClosed"),
    );
    report.type = "button";
    report.onclick = () => onReport(r);
    container.append(report);
  }
}
