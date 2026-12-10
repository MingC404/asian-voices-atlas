import { currentLanguage,t } from "./i18n/ui.js";
const words = {
  en: {
    incidents: "Incident points",
    statistics: "Police statistics",
    go: "Go",
    zip: "ZIP / ZCTA",
    zipLabel: "ZIP or Census ZCTA",
    locating: "Locating…",
    noZip: "No matching Census ZCTA. USPS ZIP codes and ZCTAs differ.",
    zipNote:
      "Navigation to a Census ZCTA representative point only. No incident ZIP assignment; precinct totals are not ZIP totals.",
    source: "Source",
    nypd: "NYPD Reported Hate Crimes",
    stop: "Stop AAPI Hate — license review pending",
    offense: "Police offense category",
    all: "All offenses",
    loading: "Loading statistics…",
    failed: "Statistics could not be loaded. Retry",
    invalid: "Invalid date range",
    complaints: "reported complaints",
    missing: "Missing data",
    missingYears: "Missing years",
    zero: "0 in snapshot",
    select: "Select a precinct for details.",
    precinct: "Precinct",
    data: "NYPD data",
    boundaries: "DCP boundaries",
    note:
      "Distinct complaint IDs, not convictions or actual risk. Early years are sparse; 2017 is missing; 2026 runs through September. Date filters include whole intersecting months. Zero means no matching record in this snapshot.",
    boundaryNote:
      "Current precinct boundaries applied to historical complaints; not a reconstruction of historical boundaries.",
    independent:
      "Official statistics; counted separately from incident points.",
    category: "ANTI-ASIAN",
  },
  zh: {
    incidents: "个案点位",
    statistics: "警方统计",
    go: "定位",
    zip: "邮编 / ZCTA",
    zipLabel: "邮编或 Census ZCTA",
    locating: "正在定位…",
    noZip: "未找到对应 Census ZCTA。USPS 邮政编码与 ZCTA 统计区域并不相同。",
    zipNote:
      "仅导航至 Census ZCTA 代表位置，不判断个案邮编归属；警区总量不等于邮编范围内数量。",
    source: "数据来源",
    nypd: "NYPD 反亚裔分类投诉记录",
    stop: "Stop AAPI Hate：再分发许可待核查",
    offense: "警方罪名分类",
    all: "全部罪名分类",
    loading: "正在加载统计…",
    failed: "无法加载统计，请重试",
    invalid: "时间范围错误",
    complaints: "条投诉记录",
    missing: "数据缺失",
    missingYears: "缺失年份",
    zero: "快照中为零",
    select: "选择警区查看详情。",
    precinct: "警区",
    data: "NYPD 数据",
    boundaries: "DCP 警区边界",
    note:
      "按唯一投诉编号统计，不代表司法定罪或实际风险。早期记录稀疏，2017 年缺失，2026 年仅至 9 月。日期筛选按完整相交月份纳入；零仅表示此快照没有匹配记录。",
    boundaryNote: "使用现行警区边界展示历史投诉，并非历史警区重建。",
    independent: "官方统计，与个案点位独立计数。",
    category: "反亚裔分类",
  },
};
const st = (k) => words[currentLanguage()][k];
export function aggregateStatistics(dataset, boundaries, f = {}) {
  const m = dataset.manifest,
    first = Number(f.year) || Number(f.from?.slice(0, 4)) ||
      Math.min(...m.observed_years),
    last = Number(f.yearend) || Number(f.year) || Number(f.to?.slice(0, 4)) ||
      Math.max(first, ...m.observed_years);
  const years = m.observed_years.filter((y) =>
    y >= first && y <= last && (!f.from || String(y) >= f.from.slice(0, 4)) &&
    (!f.to || String(y) <= f.to.slice(0, 4))
  );
  const invalid = first > last || last - first > 500 || first < 1600 ||
    last > 2100 || !!(f.from && f.to && f.from > f.to);
  const missingYears = [];
  if (!invalid) {
    for (let y = first; y <= last; y++) {
      if (!m.observed_years.includes(y)) missingYears.push(y);
    }
  }
  const cells = dataset.cells.filter((c) =>
    years.includes(c.year) && (!f.offense || c.offense === f.offense) &&
    (!f.from ||
      `${c.year}-${String(c.month).padStart(2, "0")}` >= f.from.slice(0, 7)) &&
    (!f.to ||
      `${c.year}-${String(c.month).padStart(2, "0")}` <= f.to.slice(0, 7))
  );
  const counts = new Map();
  for (const c of cells) {
    counts.set(c.precinct, (counts.get(c.precinct) || 0) + c.count);
  }
  return {
    first,
    last,
    invalid,
    missingYears,
    total: invalid ? 0 : cells.reduce((n, c) => n + c.count, 0),
    geo: {
      ...boundaries,
      features: boundaries.features.map((b) => ({
        ...b,
        properties: {
          ...b.properties,
          count: invalid ? 0 : counts.get(b.properties.precinct) || 0,
          missing: invalid || years.length === 0,
        },
      })),
    },
  };
}
export function setupExplorer(map, getLayers, onUpdate) {
  const $ = (s) => document.querySelector(s);
  let dataset,
    boundaries,
    error = false,
    loading = false,
    incidentOn = true,
    statisticsOn = true,
    zipState = "";
  const host = document.createElement("div");
  host.id = "memory-views";
  host.innerHTML =
    '<p class="layer-heading" data-i="memoryLayers"></p><div class="modes"><button id="view-incidents" aria-pressed="true"></button><button id="view-statistics" aria-pressed="true"></button></div>';
  $(".search").after(host);
  const zip = document.createElement("form");
  zip.className = "zip-search";
  zip.innerHTML =
    '<label><span id="zip-label"></span><input id="zip" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" placeholder="10001" required></label><button id="zip-go"></button><small id="zip-status" role="status"></small>';
  $("#filter-panel").before(zip);
  const panel = document.createElement("details");
  panel.id = "statistics-panel";
  panel.innerHTML =
    '<summary id="stats-heading"></summary><div class="statistics-content"><p id="stats-note" class="muted"></p><label><span id="stats-source-label"></span><select id="stats-source"><option id="stats-nypd"></option><option id="stats-stop" disabled></option></select></label><label><span id="stats-offense-label"></span><select id="stats-offense"><option value="" id="stats-all"></option></select></label><p id="stats-summary" role="status"></p><div id="stats-legend"></div><p id="precinct-detail"></p><p id="stats-limits" class="muted"></p><p><a id="stats-data-link" href="https://data.cityofnewyork.us/d/bqiq-cu78" target="_blank" rel="noopener noreferrer"></a> · <a id="stats-boundary-link" href="https://data.cityofnewyork.us/d/y76i-bdw7" target="_blank" rel="noopener noreferrer"></a></p><p id="stats-boundary-note" class="muted"></p><div id="precinct-table"></div></div>';
  $("#record-list").after(panel);
  const floating = document.createElement("div");
  floating.id = "statistics-map-legend";
  floating.className = "statistics-map-legend";
  $(".map-section").append(floating);
  async function json(path) {
    const r = await fetch(import.meta.env.BASE_URL + "data/statistics/" + path);
    if (!r.ok) throw Error("Resource unavailable");
    return r.json();
  }
  async function load() {
    if (loading || dataset) return;
    loading = true;
    error = false;
    try {
      [dataset, boundaries] = await Promise.all([
        json("nyc.json"),
        json("precincts.geojson"),
      ]);
      for (
        const name of [...new Set(dataset.cells.map((c) => c.offense))].sort()
      ) {
        const o = document.createElement("option");
        o.value = name;
        o.textContent = name;
        $("#stats-offense").append(o);
      }
    } catch {
      error = true;
    } finally {
      loading = false;
      onUpdate();
    }
  }
  $("#view-incidents").onclick = () => {
    incidentOn = !incidentOn;
    onUpdate();
  };
  $("#view-statistics").onclick = () => {
    statisticsOn = !statisticsOn;
    if (statisticsOn && !dataset) void load();
    onUpdate();
  };
  $("#stats-offense").onchange = () => {
    refresh();
    map.ny();
  };
  zip.onsubmit = async (e) => {
    e.preventDefault();
    zipState = "locating";
    refresh();
    try {
      const d = await json("zcta.json"), point = d.points[$("#zip").value];
      if (!point) zipState = "noZip";
      else {
        map.navigate(point);
        zipState = "zipNote";
      }
    } catch {
      zipState = "failed";
    }
    refresh();
  };
  function refresh() {
    const active = getLayers().memory && statisticsOn;
    host.hidden = !getLayers().memory;
    panel.hidden = !active;
    floating.hidden = !active;
    for (
      const [id, key] of Object.entries({
        "view-incidents": "incidents",
        "view-statistics": "statistics",
        "zip-label": "zip",
        "zip-go": "go",
        "stats-source-label": "source",
        "stats-nypd": "nypd",
        "stats-stop": "stop",
        "stats-offense-label": "offense",
        "stats-all": "all",
        "stats-note": "independent",
        "stats-limits": "note",
        "stats-data-link": "data",
        "stats-boundary-link": "boundaries",
        "stats-boundary-note": "boundaryNote",
      })
    ) $("#" + id).textContent = st(key);
    $("#zip").setAttribute("aria-label", st("zipLabel"));
    $("#zip-status").textContent = zipState ? st(zipState) : "";
    $("#view-incidents").setAttribute("aria-pressed", String(incidentOn));
    $("#view-statistics").setAttribute("aria-pressed", String(statisticsOn));
    if (!active) {
      document.dispatchEvent(
        new CustomEvent("ava:statistics", { detail: { count: null } }),
      );
      map.setStatistics(null);
      return;
    }
    if (!dataset) {
      document.dispatchEvent(
        new CustomEvent("ava:statistics", { detail: { count: null } }),
      );
      $("#stats-heading").textContent = st("statistics");
      $("#stats-summary").textContent = st(error ? "failed" : "loading");
      floating.textContent = st(error ? "failed" : "loading");
      map.setStatistics(null);
      return;
    }
    const f = Object.fromEntries(
      ["year", "yearend", "from", "to"].map((k) => [k, $("#" + k).value]),
    );
    f.offense = $("#stats-offense").value;
    const r = aggregateStatistics(dataset, boundaries, f);
    document.dispatchEvent(
      new CustomEvent("ava:statistics", {
        detail: {
          count: r.invalid || r.geo.features.every((f) => f.properties.missing)
            ? null
            : r.total,
        },
      }),
    );
    const noCoverage = r.geo.features.every((f) => f.properties.missing);
    const summary = r.invalid
      ? st("invalid")
      : `${noCoverage ? t("noData") : r.total} ${
        st("complaints")
      } · ${r.first}–${r.last}${
        r.missingYears.length
          ? " · " + st("missingYears") + ": " + r.missingYears.join(", ")
          : ""
      }`;
    $("#stats-heading").textContent = st("statistics") + " · " +
      (r.invalid ? "—" : noCoverage ? t("noData") : r.total);
    $("#stats-summary").textContent = summary;
    const legend = $("#stats-legend");
    legend.replaceChildren();
    for (
      const [color, label] of [
        ["#BCC1C8", st("missing")],
        ["#F2F3F5", st("zero")],
        ["#FCDADD", "1–4"],
        ["#F6A0AB", "5–9"],
        ["#F45F78", "10–19"],
        ["#F00024", "20+"],
      ]
    ) {
      const s = document.createElement("span");
      s.textContent = label;
      const i = document.createElement("i");
      i.style.background = color;
      s.prepend(i);
      legend.append(s);
    }
    floating.replaceChildren();
    const caption = document.createElement("p");
    caption.textContent = st("statistics") + " · " + summary;
    floating.append(caption, legend.cloneNode(true));
    floating.lastChild.removeAttribute("id");
    const show = (p) => {
      $("#precinct-detail").textContent = `${st("precinct")} ${p.precinct} · ${
        p.missing ? st("missing") : p.count + " " + st("complaints")
      } · ${r.first}–${r.last} · ${st("category")} · ${f.offense || st("all")}`;
      panel.open = true;
    };
    $("#precinct-detail").textContent = st("select");
    map.setStatistics(r.geo, show);
    const table = $("#precinct-table");
    table.replaceChildren();
    for (
      const b of r.geo.features.slice().sort((a, b) =>
        a.properties.precinct - b.properties.precinct
      )
    ) {
      const button = document.createElement("button");
      button.textContent = `${st("precinct")} ${b.properties.precinct}: ${
        b.properties.missing ? st("missing") : b.properties.count
      }`;
      button.onclick = () => show(b.properties);
      table.append(button);
    }
  }
  void load();
  return {
    refresh,
    reset() {
      incidentOn = true;
      statisticsOn = true;
      $("#stats-offense").value = "";
      zipState = "";
    },
    showIncidents() {
      incidentOn = true;
    },
    showStatistics() {
      statisticsOn = true;
    },
    navigateZip(value) {
      $("#zip").value = value;
      zip.requestSubmit();
    },
    incidentsEnabled: () => incidentOn,
    isStatistics: () => getLayers().memory && statisticsOn,
  };
}
