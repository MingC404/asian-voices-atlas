import "./styles/main.css";
import "./styles/phase4.css";
import "./styles/phase5.css";
import "./styles/phase6.css";
import { createCounters } from "./counters.js";
import {
  dataMode,
  fetchPublishedEvents,
  fetchPublishedIncidents,
  submissionsEnabled,
} from "./services/data";
import { filterRecords } from "./filters";
import { actionStatus, recordDate } from "./services/records";
import { element, renderDetails, renderResults } from "./sidebar";
import { createMap } from "./map";
import { setupSubmission } from "./submission";
import { setupCorrections } from "./corrections";
import { layout } from "./layout";
import { applyTranslations, currentLanguage, t, valueLabel } from "./i18n/ui";
import { setupExplorer } from "./statistics.js";

document.querySelector("#app").innerHTML = layout();
let mode = "both",
  selected = null,
  records = [],
  visible = [],
  loading = true,
  loadError = "",
  checked = null,
  submission;
const layers = { memory: true, action: true };
const reportCorrection = setupCorrections();
const map = createMap(
  (id) => select(id),
  (coords) => submission?.setLocation(coords),
);
const fields = [
  "search",
  "type",
  "timing",
  "format",
  "from",
  "to",
  "year",
  "yearend",
];
const $ = (selector) => document.querySelector(selector);
const counters = createCounters();
const explorer = setupExplorer(map, () => layers, () => update());
const periodLabel = element("label", "", "period-field");
const periodTitle = element("span", t("timePeriod"));
periodTitle.dataset.i = "timePeriod";
const period = document.createElement("select");
period.id = "period";
period.append(new Option(t("allYears"), ""));
for (const year of Array.from({ length: 12 }, (_, i) => String(2026 - i))) {
  period.append(new Option(year, year));
}
periodLabel.append(periodTitle, period);
$("#memory-views").before(periodLabel);
const timingLabel = $("#timing").closest("label");
timingLabel.classList.add("action-status-field");
$("#filter-panel").before(timingLabel);
period.onchange = () => {
  $("#year").value = period.value;
  $("#yearend").value = "";
  update();
  if (visible.some((r) => r.coordinates)) map.fitRecords(visible);
  else if (explorer.isStatistics()) map.ny();
};
function readFilters() {
  return Object.fromEntries([
    ["mode", mode],
    ...fields.map((
      key,
    ) => [
      key,
      key === "search" && /^\d{5}$/.test($("#search").value.trim())
        ? ""
        : $("#" + key).value,
    ]),
  ]);
}
function resetInputs() {
  for (const key of fields) $("#" + key).value = key === "timing" ? "all" : "";
  period.value = "";
}
function setMode(next) {
  if (next === "memory" || next === "action") {
    layers.memory = next === "memory";
    layers.action = next === "action";
  }
  mode = layers.memory && layers.action
    ? "both"
    : layers.memory
    ? "memory"
    : layers.action
    ? "action"
    : "none";
  $("#type").closest("label").hidden = false;
  document.querySelectorAll("[data-mode]").forEach((b) => {
    const active = layers[b.dataset.mode];
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
    b.setAttribute("aria-controls", "results");
    b.tabIndex = 0;
  });
  $("#results").setAttribute("role", "region");
  $("#results").removeAttribute("aria-labelledby");
  document.querySelectorAll("[data-action-filter]").forEach((el) =>
    el.hidden = !layers.action
  );
  if (mode === "memory") {
    $("#format").value = "";
    $("#timing").value = "all";
  }
  const type = $("#type"), previous = type.value;
  type.replaceChildren(element("option", t("allTypes")));
  type.firstChild.value = "";
  for (
    const value of [
      ...new Set(
        records.filter((r) => mode === "both" || r.kind === mode).map((r) =>
          r.action_type || r.incident_type
        ),
      ),
    ].sort()
  ) {
    const o = element("option", valueLabel(value));
    o.value = value;
    type.append(o);
  }
  if ([...type.options].some((o) => o.value === previous)) {
    type.value = previous;
  }
}
function update() {
  const filters = readFilters();
  const filtered = filterRecords(records, filters);
  counters.records(filtered, !loading && !loadError);
  visible = filtered.filter((r) =>
    r.kind !== "memory" || explorer.incidentsEnabled()
  );
  if (mode === "action") {
    const rank = { upcoming: 0, ongoing: 1, past: 2, cancelled: 3, unknown: 4 };
    visible.sort((a, b) =>
      rank[actionStatus(a)] - rank[actionStatus(b)] ||
      (actionStatus(a) === "upcoming" ? 1 : -1) *
        recordDate(a).localeCompare(recordDate(b))
    );
  }
  renderResults($("#results"), visible, selected, (id) => select(id), {
    empty: t("empty"),
    online: t("online"),
  });
  $("#count").textContent = `${visible.length} ${t("results")}`;
  if (mode === "none") {
    $("#results").replaceChildren(element("p", t("layersOff"), "empty"));
  }
  $("#data-status").hidden = !loading && !loadError;
  $("#data-status").textContent = loading
    ? t("loading")
    : loadError
    ? (currentLanguage() === "zh"
      ? t("loadError") + safeDiagnostic(loadError)
      : loadError)
    : "";
  $("#results").hidden = loading || !!loadError;
  $("#submit-event").disabled = loading || !!loadError;
  $("#mode-label").textContent = t(dataMode === "demo" ? "demo" : "live");
  $("#dataset-state").classList.toggle("demo-banner", dataMode === "demo");
  $("#data-summary").textContent = dataMode === "demo"
    ? t("demoNotice")
    : `${records.length} ${t("published")}${
      checked
        ? " · " + t("lastChecked") + " " +
          checked.toLocaleTimeString(
            currentLanguage() === "zh" ? "zh-CN" : "en-US",
            { hour: "2-digit", minute: "2-digit" },
          )
        : ""
    }`;
  $("#filter-count").textContent =
    fields.filter((k) =>
      k !== "search" && $("#" + k).value && $("#" + k).value !== "all"
    ).length || "";
  map.setRecords(visible);
  explorer.refresh();
}
function safeDiagnostic(message) {
  return message.match(/\(HTTP \d{3}(?: \/ [A-Z0-9_]+)?\)/)?.[0] || "";
}
function showDetails() {
  const r = records.find((r) => r.id === selected);
  const restoreFocus = $("#details").contains(document.activeElement);
  $("#browse").hidden = false;
  renderDetails($("#details"), r, back, reportCorrection, {
    records,
    onRelated: (id) => select(id, { switchMode: true }),
    reportsEnabled: submissionsEnabled,
  });
  if (r) map.showRecordPopup(r, $("#details"));
  else map.hideRecordPopup();
  if (r && restoreFocus) $("#details .close-details").focus({ preventScroll: true });
}
function select(id, { switchMode = false } = {}) {
  const r = records.find((r) => r.id === id);
  if (!r) return;
  selected = id;
  if (innerWidth <= 760) {
    $("#sidebar").classList.remove("open");
    $("#mobile-toggle").setAttribute("aria-expanded", "false");
    $("#mobile-toggle").textContent = t("records");
  }
  $("#link-status").hidden = true;
  if (switchMode) {
    resetInputs();
    setMode(r.kind);
  }
  update();
  showDetails();
  map.select(r);
  writeLocation(r);
  map.resize();
}
function writeLocation(r) {
  const url = new URL(location.href);
  url.searchParams.delete("incident");
  url.searchParams.delete("event");
  if (r) url.searchParams.set(r.kind === "memory" ? "incident" : "event", r.id);
  history.replaceState(null, "", url);
}
function back() {
  selected = null;
  $("#browse").hidden = false;
  $("#details").hidden = true;
  map.hideRecordPopup();
  map.select(null);
  writeLocation(null);
  update();
}
$("#details").addEventListener("cancel", (event) => {
  event.preventDefault();
  back();
});
function openFromLocation() {
  const params = new URL(location.href).searchParams;
  const incident = params.get("incident"), event = params.get("event");
  if (!incident && !event) return;
  const r = records.find((r) =>
    r.id === (incident || event) && r.kind === (incident ? "memory" : "action")
  );
  if (r && !(incident && event)) {
    if (innerWidth <= 760) {
      $("#sidebar").classList.add("open");
      $("#mobile-toggle").setAttribute("aria-expanded", "true");
      $("#mobile-toggle").textContent = t("showMap");
    }
    select(r.id, { switchMode: true });
  } else {
    $("#link-status").textContent = t("unavailable");
    $("#link-status").hidden = false;
  }
}
function translate() {
  applyTranslations();
  period.options[0].textContent = t("allYears");
  $("#submit-event").textContent = t(
    submissionsEnabled ? "submit" : "submitClosed",
  );
  setMode(mode);
  update();
  if (selected) showDetails();
  document.dispatchEvent(new Event("ava:language"));
  map.translate?.();
  $("#mobile-toggle").textContent = t(
    $("#sidebar").classList.contains("open") ? "showMap" : "records",
  );
}
document.querySelectorAll("[data-mode]").forEach((button) => {
  button.onclick = () => {
    selected = null;
    $("#browse").hidden = false;
    $("#details").hidden = true;
    map.select(null);
    writeLocation(null);
    const kind = button.dataset.mode;
    if (mode === kind) {
      layers.memory = true;
      layers.action = true;
    } else {
      layers.memory = kind === "memory";
      layers.action = kind === "action";
    }
    map.hideRecordPopup();
    setMode();
    update();
  };
  button.onkeydown = (e) => {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const tabs = [...document.querySelectorAll("[data-mode]")],
      index = tabs.indexOf(button);
    const next = e.key === "Home" ? 0 : e.key === "End" ? 1 : (index + 1) % 2;
    tabs[next].focus();
  };
});
for (const key of fields) $("#" + key).addEventListener("input", update);
for (const key of fields) {
  $("#" + key).addEventListener("change", () => {
    if (key === "search" && /^\d{5}$/.test($("#search").value.trim())) {
      explorer.navigateZip($("#search").value.trim());
      return;
    }
    if (visible.some((r) => r.coordinates)) map.fitRecords(visible);
    else if (
      explorer.isStatistics() && ["year", "yearend", "from", "to"].includes(key)
    ) map.ny();
  });
}
$("#clear").onclick = () => {
  resetInputs();
  $("#browse").scrollTop = 0;
  layers.memory = true;
  layers.action = true;
  setMode();
  explorer.reset();
  selected = null;
  $("#details").hidden = true;
  map.hideRecordPopup();
  map.select(null);
  writeLocation(null);
  map.nation();
  update();
};
document.addEventListener(
  "ava:statistics",
  (e) => counters.complaints(e.detail.count),
);
document.querySelectorAll("[data-counter]").forEach((button) =>
  button.onclick = () => {
    if (button.dataset.counter === "complaints") {
      setMode("memory");
      explorer.showStatistics();
      update();
      $("#statistics-panel").open = true;
    } else {
      setMode(button.dataset.counter);
      explorer.showIncidents();
      update();
      $("#record-list").open = true;
    }
    if (innerWidth <= 760) $("#sidebar").classList.add("open");
  }
);
$("#language").onclick = () => {
  document.documentElement.lang = currentLanguage() === "en" ? "zh" : "en";
  translate();
};
$("#nation").onclick = () => map.nation();
$("#ny").onclick = () => map.ny();
$("#mobile-toggle").onclick = () => {
  const open = $("#sidebar").classList.toggle("open");
  $("#mobile-toggle").setAttribute("aria-expanded", String(open));
  $("#mobile-toggle").textContent = t(open ? "showMap" : "records");
  map.resize();
};
const info = $("#info");
info.querySelector(".close").onclick = () => info.close();
document.querySelectorAll("[data-info]").forEach((button) =>
  button.onclick = () => {
    const zh = currentLanguage() === "zh",
      about = button.dataset.info === "about";
    const content = $("#info-content");
    content.replaceChildren(element("h2", t(about ? "about" : "methodology")));
    const paragraphs = about
      ? (zh
        ? [
          "Asian Voices Atlas 是关注亚裔美国人历史记忆与公开社区行动的公共信息地图。",
          submissionsEnabled
            ? "历史个案、官方统计、社区行动分别管理，不合并为“危险程度”指标。公众提交与纠错经审核后才会公开。"
            : "历史个案、官方统计、社区行动分别管理，不合并为“危险程度”指标。公众提交暂未开放。",
        ]
        : [
          "Asian Voices Atlas documents Asian American memory and publicly announced community action.",
          submissionsEnabled
            ? "Curated cases, official statistics and community actions are separate datasets. Their counts are not a measure of neighborhood danger. Public submissions and corrections are reviewed before publication."
            : "Curated cases, official statistics and community actions are separate datasets. Their counts are not a measure of neighborhood danger. Public intake is currently closed.",
        ])
      : (zh
        ? [
          "伤害事件、偏见动机指控与司法认定的仇恨犯罪是不同概念，不能根据受害者族裔推断动机。",
          "个案收录受语言、媒体关注和举报差异影响，不能用于估计真实发生率。地点按城市或街区泛化，未确定的日期只显示已知精度。",
          "官方统计独立处理，不将警区或行政区记录绘制成精确案件点位。只收录公开活动，不追踪参与者。自愿提供的联系信息仅供授权审核员核实，不公开展示。",
          "译文为编辑辅助表述，非来源机构官方译文。演示模式中的全部记录为虚构示例。",
        ]
        : [
          "Reported harm, allegations of bias and legally established hate crimes are distinct. Identity alone does not establish motive.",
          "Coverage reflects reporting, language and archival gaps. Locations are generalized; uncertain dates retain only their known precision.",
          "Official statistics are kept separately; precinct or borough counts are never turned into precise incident points. Only public events are eligible. We do not track participants. Optional contacts are private to authorized reviewers and never published.",
          "Editorial translations are not official source statements. All demonstration records are fictional.",
        ]);
    paragraphs.forEach((p) => content.append(element("p", p)));
    info.showModal();
  }
);
window.addEventListener("popstate", () => {
  selected = null;
  $("#browse").hidden = false;
  $("#details").hidden = true;
  map.hideRecordPopup();
  map.select(null);
  update();
  openFromLocation();
});
translate();
async function load() {
  try {
    const [incidents, events] = await Promise.all([
      fetchPublishedIncidents(),
      fetchPublishedEvents(),
    ]);
    records = [
      ...incidents.map((r) => ({ ...r, kind: "memory" })),
      ...events.map((r) => ({ ...r, kind: "action" })),
    ];
    const years = [
      ...new Set([
        ...records.map((r) => recordDate(r).slice(0, 4)),
        ...Array.from({ length: 12 }, (_, i) => String(2026 - i)),
      ]),
    ].filter((y) => /^\d{4}$/.test(y)).sort().reverse();
    for (const option of [...period.options].slice(1)) option.remove();
    for (const year of years) period.append(new Option(year, year));
    submission = setupSubmission(incidents, map);
    checked = new Date();
    loading = false;
    setMode(mode);
    translate();
    openFromLocation();
  } catch (error) {
    loading = false;
    loadError = error.message;
    records = [];
    update();
  }
}
load();
setInterval(() => {
  if (!loading && !loadError) {
    update();
    if (selected) showDetails();
  }
}, 60000);
