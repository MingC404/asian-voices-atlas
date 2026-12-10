import "./styles/main.css";
import "./styles/admin.css";
import "./styles/phase4.css";
import "./styles/phase5.css";
import { createClient } from "@supabase/supabase-js";
import { normalizeProjectUrl } from "./services/supabase-config.js";
import { valueLabel } from "./i18n/ui.js";
import { displayEventTime } from "./services/records.js";
let language = localStorage.getItem("ava:admin-language") === "zh"
  ? "zh"
  : "en";
const a = (en, zh) => language === "zh" ? zh : en,
  $ = (s) => document.querySelector(s),
  el = (tag, text, className) => {
    const e = document.createElement(tag);
    e.textContent = text;
    if (className) e.className = className;
    return e;
  };
const navNames = {
  submissions: ["Submissions", "公众提交"],
  events: ["Community Actions", "社区行动"],
  reports: ["Correction Reports", "纠错反馈"],
  audit: ["Audit Log", "审核日志"],
  incidents: ["Memory Archive", "历史档案"],
  staff: ["Team & Roles", "团队与权限"],
};
const fieldNames = {
  organizer_contact: ["Organizer contact (private)", "组织者联系方式（私有）"],
  submitter_contact: ["Submitter contact (private)", "提交者联系方式（私有）"],
  title: ["Title", "标题"],
  title_zh: ["Chinese title", "中文标题"],
  description: ["Description", "说明"],
  organizer: ["Organizer", "主办方"],
  action_type: ["Action type", "行动类型"],
  format: ["Format", "形式"],
  start_datetime: [
    "Start (ISO 8601 with offset)",
    "开始时间（含时区偏移的 ISO 8601）",
  ],
  end_datetime: ["End (optional)", "结束时间（可选）"],
  timezone: ["Timezone", "时区"],
  city: ["City", "城市"],
  state: ["State", "州"],
  public_location: ["Public venue", "公共活动地点"],
  longitude: ["Longitude", "经度"],
  latitude: ["Latitude", "纬度"],
  official_url: ["Official source URL", "官方来源链接"],
  related_incident_id: ["Related record ID", "关联记录编号"],
  event_status: ["Action status", "行动状态"],
  publication_status: ["Publication", "发布状态"],
  date: ["Date", "日期"],
  date_text: ["Partial date", "年份或月份"],
  date_precision: ["Date precision", "日期精度"],
  location_precision: ["Location precision", "地点精度"],
  bias_status: ["Bias assessment", "动机评估"],
  legal_status: ["Legal status", "司法状态"],
  source_urls: ["Source URLs (one per line)", "来源链接（每行一个）"],
  start_date: ["Start date", "开始日期"],
  time_precision: ["Time precision", "时间精度"],
  status: ["Status", "处理状态"],
  submitted_at: ["Submitted", "提交时间"],
  moderation_status: ["Review status", "审核状态"],
  moderation_notes: ["Review notes", "审核备注"],
  reviewed_at: ["Reviewed", "审核时间"],
  action: ["Operation", "操作"],
  occurred_at: ["Time", "时间"],
};
const label = (k) =>
    fieldNames[k] ? a(...fieldNames[k]) : k.replaceAll("_", " "),
  short = (id) => id ? "…" + id.slice(-8) : "";
const terms = {
  pending: ["Pending", "待审核"],
  held: ["On hold", "暂缓"],
  approved: ["Approved", "已通过"],
  rejected: ["Rejected", "已拒绝"],
  published: ["Published", "已发布"],
  draft: ["Draft", "草稿"],
  archived: ["Withdrawn", "已撤下"],
  resolved: ["Resolved", "已处理"],
  dismissed: ["Dismissed", "不予处理"],
  owner: ["Owner", "所有者"],
  moderator: ["Moderator", "审核员"],
  data_editor: ["Data Editor", "资料编辑"],
  scheduled: ["Scheduled", "已公告"],
  changed: ["Changed", "信息变更"],
  completed: ["Completed", "已结束"],
  day: ["Day", "日期"],
  month: ["Month", "月份"],
  year: ["Year", "年份"],
  minute: ["Exact time", "具体时间"],
  approve: ["Approve", "批准"],
  reject: ["Reject", "拒绝"],
  hold: ["Hold", "暂缓"],
  set_role: ["Role change", "角色变更"],
  bootstrap_owner: ["Initial Owner setup", "首次所有者设置"],
  edit_submissions: ["Submission edited", "编辑提交"],
  edit_events: ["Action edited", "编辑行动"],
  edit_incidents: ["Memory edited", "编辑历史档案"],
  edit_reports: ["Correction processed", "处理纠错"],
  incorrect_information: ["Incorrect information", "信息错误"],
  cancelled: ["Cancelled", "已取消"],
  privacy: ["Privacy concern", "隐私问题"],
  unsafe: ["Unsafe content", "不安全内容"],
  other: ["Other", "其他"],
};
const term = (v) => terms[v] ? a(...terms[v]) : valueLabel(v);
let client,
  identity,
  account = "",
  kind = "submissions",
  rows = [],
  offset = 0,
  busy = false,
  selectedRecord = null,
  statusKey = "welcome",
  lastDiagnostic = "";
const selected = new Set();
let submissionView = "pending", reviewAudit = [];
function status(key) {
  statusKey = key;
  const messages = {
    welcome: [
      "Sign in with your authorized staff account. Refreshing this page ends the in-memory session.",
      "请使用已授权的独立账号登录。刷新页面需重新登录。",
    ],
    loaded: [
      "Records loaded. Submission counts cover all submissions; other collections show one page.",
      "记录已加载；公众提交数量覆盖全部提交，其他栏目按页显示。",
    ],
    saved: ["Saved with an audit record.", "已保存并记录审核历史。"],
    reviewed: [
      "Review saved. The list and counts have been refreshed.",
      "审核已保存，列表与数量已更新。",
    ],
    role: [
      "Role updated. Revocation applies immediately to new operations.",
      "角色已更新；撤权对后续操作立即生效。",
    ],
    error: [
      "The operation failed. No success is confirmed. Check permissions or reload changed records.",
      "操作失败，未确认成功。请检查权限，或刷新已被修改的记录。",
    ],
    select: ["Select specific records first.", "请先勾选具体记录。"],
  };
  $("#admin-status").textContent = messages[key] ? a(...messages[key]) : key;
}
function shell() {
  document.documentElement.lang = language;
  $("#admin-app").innerHTML =
    `<header><a class="brand" href="./"><strong class="ava-logo">AVA</strong><span>Asian Voices Atlas</span></a><nav><button id="admin-language">${
      a("中文", "English")
    }</button><button id="signout" hidden>${
      a("Sign out", "退出")
    }</button></nav></header><main class="admin-main"><form id="login"><h1>${
      a("Staff sign in", "审核后台登录")
    }</h1><p>${
      a(
        "Authorized staff only. Public visitors do not need an account.",
        "仅限已授权工作人员；公众浏览不需要账号。",
      )
    }</p><label>${
      a("Email", "邮箱")
    }<input name="email" type="email" autocomplete="username" required></label><label>${
      a("Password", "密码")
    }<input name="password" type="password" autocomplete="current-password" required></label><button class="primary">${
      a("Sign in", "登录")
    }</button></form><p id="admin-status" role="status"></p><section id="workspace" hidden><p id="identity"></p><nav id="collections" aria-label="${
      a("Staff sections", "后台栏目")
    }"></nav><nav id="submission-views" hidden></nav><div class="admin-toolbar"><label><span id="admin-search-label">${
      a("Search this page", "搜索当前页")
    }</span><input id="admin-search" type="search"></label><label>${
      a("Status", "状态")
    }<select id="admin-filter" aria-label="${a("Status", "状态")}"><option value="">${a("All", "全部")}</option>${
      [
        "pending",
        "held",
        "approved",
        "rejected",
        "published",
        "draft",
        "archived",
      ].map((v) => `<option value="${v}">${term(v)}</option>`).join("")
    }</select></label></div><p id="pending-count"></p><div class="admin-pagination"><button id="refresh">${
      a("Refresh", "刷新")
    }</button><button id="previous">${
      a("Previous", "上一页")
    }</button><span id="page-number"></span><button id="more">${
      a("Next", "下一页")
    }</button><button id="batch">${
      a("Approve selected", "批准选中项")
    }</button></div><div id="admin-list"></div><section id="editor" hidden></section><form id="roles" hidden><h2>${
      a("Team & Roles", "团队与权限")
    }</h2><p>${
      a(
        "Create a password account in Supabase Authentication → Users first, then grant its User UID a role here. Email invitations still need a separate password setup flow.",
        "先在 Supabase Authentication → Users 创建密码账号，再在此按 User UID 授权。邮件邀请目前仍缺少独立设密流程。",
      )
    }</p><label>${
      a("Account ID", "账号编号")
    }<input name="user" required pattern="[0-9a-fA-F-]{36}"></label><label>${
      a("Role", "角色")
    }<select name="role">${
      ["moderator", "data_editor", "owner", ""].map((v) =>
        `<option value="${v}">${v ? term(v) : a("Revoke", "撤销")}</option>`
      ).join("")
    }</select></label><label>${
      a("Reason", "原因")
    }<input name="notes" required maxlength="4000"></label><button>${
      a("Confirm role change", "确认角色变更")
    }</button></form></section><details class="diagnostics"><summary>${
      a("Detailed diagnostics", "详细诊断")
    }</summary><pre id="diagnostic"></pre></details></main>`;
  bind();
  status(statusKey);
  $("#diagnostic").textContent = lastDiagnostic;
}
async function rpc(name, args = {}) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw Error(`${error.code || "RPC"}: ${error.message}`);
  return data;
}
async function action(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    lastDiagnostic = e.message;
    $("#diagnostic").textContent = lastDiagnostic;
    status("error");
  } finally {
    busy = false;
  }
}
const recordId = (r) => r.submission_id || r.report_id || r.id || r.user_id;
function safeSource(url) {
  try {
    const u = new URL(url);
    return ["https:", "http:"].includes(u.protocol) && !u.username &&
        !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
async function load() {
  identity = await rpc("admin_identity");
  if (!identity?.role) {
    $("#workspace").hidden = true;
    throw Error("Staff authorization required");
  }
  if (kind === "submissions") {
    const submissions = [];
    for (let pageOffset = 0; pageOffset <= 100000; pageOffset += 100) {
      const page = await rpc("admin_list", { p_kind: kind, p_offset: pageOffset });
      submissions.push(...page);
      if (page.length < 100) break;
      if (pageOffset === 100000) throw Error("Too many submissions to summarize safely.");
    }
    rows = [...new Map(submissions.map(row => [row.submission_id, row])).values()];
    // Audit is optional enrichment. A missing audit response must not hide the queue.
    try { reviewAudit = await rpc("admin_list", { p_kind: "audit", p_offset: 0 }); }
    catch { reviewAudit = []; }
  } else {
    rows = await rpc("admin_list", { p_kind: kind, p_offset: offset });
  }
  selected.clear();
  selectedRecord = null;
  $("#editor").hidden = true;
  render();
  status("loaded");
}
function setupWorkspace() {
  if (!identity?.role) return;
  $("#login").hidden = true;
  $("#workspace").hidden = false;
  $("#signout").hidden = false;
  $("#identity").textContent = (account || a("Staff account", "工作人员账号")) +
    " · " + term(identity.role);
  const kinds = identity.role === "data_editor" ? ["incidents", "audit"] : [
    "submissions",
    "events",
    "reports",
    "audit",
    ...(identity.role === "owner" ? ["incidents", "staff"] : []),
  ];
  $("#collections").replaceChildren();
  for (const k of kinds) {
    const b = el("button", a(...navNames[k]));
    b.classList.toggle("active", kind === k);
    b.setAttribute("aria-current", kind === k ? "page" : "false");
    b.onclick = () =>
      action(async () => {
        kind = k;
        offset = 0;
        $("#admin-search").value = "";
        $("#admin-filter").value = "";
        if (k === "submissions") submissionView = "pending";
        setupWorkspace();
        await load();
      });
    $("#collections").append(b);
  }
  $("#roles").hidden = identity.role !== "owner" || kind !== "staff";
}
function configureSubmissionViews() {
  const isSubmissions = kind === "submissions";
  const nav = $("#submission-views"), filter = $("#admin-filter");
  nav.hidden = !isSubmissions;
  nav.setAttribute("aria-label", a("Submission views", "提交视图"));
  nav.replaceChildren();
  $("#admin-search-label").textContent = isSubmissions
    ? a("Search submissions", "搜索公众提交") : a("Search this page", "搜索当前页");
  if (isSubmissions) {
    for (const [view, en, zh] of [["pending", "Needs review", "待审核"], ["held", "On hold", "暂缓"], ["reviewed", "Reviewed", "已处理"]]) {
      const count = rows.filter(r => view === "reviewed"
        ? ["approved", "rejected"].includes(r.moderation_status) : r.moderation_status === view).length;
      const button = el("button", "");
      button.type = "button";
      button.dataset.submissionView = view;
      button.className = "submission-view " + view;
      button.setAttribute("aria-pressed", String(view === submissionView));
      button.append(el("span", a(en, zh)), el("strong", String(count), "view-count"));
      button.onclick = () => {
        submissionView = view;
        offset = 0;
        selectedRecord = null;
        $("#editor").hidden = true;
        filter.value = "";
        render();
      };
      nav.append(button);
    }
  }
  const previous = filter.value;
  filter.replaceChildren();
  const statuses = isSubmissions
    ? submissionView === "reviewed" ? ["", "approved", "rejected"] : [submissionView]
    : ["", "pending", "held", "approved", "rejected", "published", "draft", "archived"];
  for (const value of statuses) {
    const option = el("option", value ? term(value) : a("All results", "全部结果"));
    option.value = value;
    filter.append(option);
  }
  if (statuses.includes(previous)) filter.value = previous;
  filter.closest("label").hidden = isSubmissions && submissionView !== "reviewed";
}
function statusBadge(value) {
  return el("span", term(value), "record-status status-" + value);
}
function staffTime(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(date)
    : a("Not recorded", "未记录");
}
function linkedAction(row) {
  const box = el("div", "", "submission-link");
  if (row.moderation_status !== "approved") return box;
  if (!row.published_event_id) {
    box.append(el("p", a("Approved; no linked Action ID recorded.", "已通过，尚无关联 Action 编号记录。")));
    return box;
  }
  const link = el("a", a("View linked Action", "查看关联 Action"));
  const url = new URL("./", location.href);
  url.searchParams.set("event", row.published_event_id);
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  box.append(link, el("span", short(row.published_event_id), "linked-action-id"), el("p",
    a("Approval may link to an existing Action; it does not always create a new activity.", "审批可能关联已有 Action，不一定新增活动。")));
  const count = rows.filter(r => r.moderation_status === "approved" && r.published_event_id === row.published_event_id).length;
  if (count > 1) box.append(el("p", a(`${count} approved submissions link to this same Action.`, `${count} 条已通过提交关联同一条 Action。`)));
  return box;
}
function renderSubmissions(list, query, filter) {
  const reviewed = submissionView === "reviewed";
  const matching = rows.filter(row => {
    if (reviewed ? !["approved", "rejected"].includes(row.moderation_status) : row.moderation_status !== submissionView) return false;
    return (!filter || row.moderation_status === filter) && (!query || JSON.stringify(row).toLowerCase().includes(query));
  }).sort((x, y) => reviewed
    ? (Date.parse(y.reviewed_at) || 0) - (Date.parse(x.reviewed_at) || 0)
    : (Date.parse(x.submitted_at) || 0) - (Date.parse(y.submitted_at) || 0));
  offset = Math.min(offset, Math.max(0, Math.ceil(matching.length / 100) - 1) * 100);
  $("#previous").disabled = offset === 0;
  $("#more").disabled = offset + 100 >= matching.length;
  $("#page-number").textContent = a("Page ", "第 ") + (offset / 100 + 1) + a("", " 页");
  $("#pending-count").textContent = a(
    `All submissions: ${rows.filter(r => r.moderation_status === "pending").length} need review · ${rows.filter(r => r.moderation_status === "held").length} on hold · ${matching.length} match this view and search`,
    `全部提交：${rows.filter(r => r.moderation_status === "pending").length} 条待审核 · ${rows.filter(r => r.moderation_status === "held").length} 条暂缓 · 当前视图及搜索匹配 ${matching.length} 条`,
  );
  for (const row of matching.slice(offset, offset + 100)) {
    const card = el("article", "", "submission-card");
    card.dataset.submissionId = row.submission_id;
    const heading = el("div", "", "submission-heading");
    if (reviewed) heading.append(statusBadge(row.moderation_status));
    heading.append(el("h2", row.title));
    if (!reviewed) heading.append(statusBadge(row.moderation_status));
    card.append(heading);
    if (reviewed) {
      card.append(el("p", a("Reviewed: ", "审核时间：") + staffTime(row.reviewed_at), "submission-review-time"));
      const audit = reviewAudit.find(log => log.target_id === row.submission_id && log.action === (row.moderation_status === "approved" ? "approve" : "reject") &&
        (!log.after_record?.reviewed_at || log.after_record.reviewed_at === row.reviewed_at));
      if (audit?.actor_id) card.append(el("p", a("Reviewer account: ", "审核人账号：") + short(audit.actor_id), "submission-reviewer"));
    }
    card.append(el("p", a("Activity: ", "活动时间：") + displayEventTime(row, language), "submission-event-time"),
      el("p", a("Submitted: ", "提交时间：") + staffTime(row.submitted_at), "submission-submitted-time"));
    if (row.moderation_status === "approved") card.append(linkedAction(row));
    if (!reviewed && rows.some(other => other.submission_id !== row.submission_id &&
      ((row.official_url && other.official_url === row.official_url) ||
        (other.title === row.title && other.start_datetime === row.start_datetime)))) {
      card.append(el("p", a("Possible matching submission. Compare sources and linked Actions before approval.", "可能存在相同活动的提交，请在审核前对照来源与关联 Action。"), "submission-duplicate"));
    }
    const button = el("button", reviewed ? a("View submission", "查看提交") : a("View and review", "查看并审核"), "review-entry");
    button.type = "button";
    button.onclick = () => edit(row);
    card.append(button);
    list.append(card);
  }
  if (!list.children.length) list.append(el("p", a("No records match this view and search.", "当前视图及搜索条件下没有记录。"), "submission-empty"));
}
function render() {
  setupWorkspace();
  configureSubmissionViews();
  const query = $("#admin-search").value.toLowerCase(),
    filter = $("#admin-filter").value,
    list = $("#admin-list");
  list.replaceChildren();
  $("#batch").hidden = true;
  if (kind === "submissions") {
    renderSubmissions(list, query, filter);
    return;
  }
  $("#previous").disabled = offset === 0;
  $("#more").disabled = rows.length < 100;
  $("#page-number").textContent = a("Page ", "第 ") + (offset / 100 + 1) +
    a("", " 页");
  $("#pending-count").textContent = `${a("This page", "当前页")} · ${
    rows.filter((r) => r.moderation_status === "pending").length
  } ${term("pending")} · ${
    rows.filter((r) => r.moderation_status === "held").length
  } ${term("held")} · ${rows.length} ${a("records", "条记录")}`;
  if (kind !== "submissions") {
    $("#pending-count").textContent = `${
      a("This page", "当前页")
    } · ${rows.length} ${a("records", "条记录")}`;
  }
  const sorted = rows.slice().sort((x, y) => {
    const xt = new Date(x.start_datetime).getTime(),
      yt = new Date(y.start_datetime).getTime(),
      n = Date.now();
    return Number(!(xt > n)) - Number(!(yt > n)) ||
      (xt > n && yt > n ? xt - yt : 0);
  });
  for (const r of sorted) {
    if (query && !JSON.stringify(r).toLowerCase().includes(query)) continue;
    if (
      filter &&
      (r.moderation_status || r.publication_status || r.status) !== filter
    ) continue;
    const card = el("article", "");
    if (
      kind === "submissions" &&
      ["pending", "held"].includes(r.moderation_status)
    ) {
      const c = document.createElement("input");
      c.type = "checkbox";
      c.setAttribute("aria-label", a("Select ", "选择 ") + r.title);
      c.checked = selected.has(recordId(r));
      c.onchange = () =>
        c.checked ? selected.add(recordId(r)) : selected.delete(recordId(r));
      card.append(c);
    }
    const b = el(
      "button",
      r.title || (r.action && term(r.action)) ||
        (r.user_id
          ? a("Account ", "账号 ") + short(r.user_id)
          : (r.issue_type && term(r.issue_type)) || short(recordId(r))),
    );
    b.onclick = () => edit(r);
    card.append(
      b,
      el(
        "p",
        [
          r.action_type && term(r.action_type),
          r.start_datetime || r.start_date,
          r.city,
          r.state,
          r.submitted_at || r.occurred_at,
          term(
            r.moderation_status || r.publication_status || r.status || r.role ||
              "",
          ),
        ].filter(Boolean).join(" · "),
      ),
    );
    if (
      kind === "submissions" && rows.some((other) =>
        other !== r &&
        (other.official_url === r.official_url ||
          (other.title === r.title &&
            other.start_datetime === r.start_datetime))
      )
    ) {
      card.append(
        el(
          "p",
          a(
            "Possible duplicate on this page. Compare sources before approval.",
            "当前页可能存在重复活动，请核对来源后审核。",
          ),
        ),
      );
    }
    list.append(card);
  }
  if (!list.children.length) {
    list.append(
      el(
        "p",
        a(
          "No records match this page and filter.",
          "当前页及筛选条件下没有记录。",
        ),
      ),
    );
  }
}
function edit(r) {
  selectedRecord = r;
  const box = $("#editor");
  box.hidden = false;
  box.replaceChildren(el("h2", r.title || a("Record details", "记录详情")));
  if (kind === "submissions") {
    box.append(statusBadge(r.moderation_status));
    if (r.moderation_status === "approved") box.append(linkedAction(r));
  }
  const dl = el("dl", "");
  dl.className = "record-details-grid";
  for (
    const k of [
      "description",
      "action_type",
      "format",
      "start_datetime",
      "end_datetime",
      "timezone",
      "city",
      "state",
      "public_location",
      "organizer",
      "organizer_contact",
      "submitter_contact",
      "submitted_at",
      "moderation_status",
      "moderation_notes",
      "reviewed_at",
      "action",
      "occurred_at",
    ]
  ) {
    if (r[k] != null) {
      dl.append(
        el("dt", label(k)),
        el("dd", typeof r[k] === "string" ? term(r[k]) : JSON.stringify(r[k])),
      );
    }
  }
  box.append(dl);
  for (
    const url of [r.official_url, r.source_url, ...(r.source_urls || [])]
      .filter(Boolean)
  ) {
    const safe = safeSource(url);
    if (safe) {
      const link = el("a", a("Open Source", "查看来源"));
      link.href = safe;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      box.append(link);
    }
  }
  const diagnostic = el("details", "");
  diagnostic.className = "diagnostics";
  diagnostic.append(
    el(
      "summary",
      a("Record diagnostics / full audit snapshot", "记录诊断与完整审核快照"),
    ),
    el("pre", JSON.stringify(r, null, 2)),
  );
  box.append(diagnostic);
  if (["audit", "staff"].includes(kind)) return;
  if (kind === "submissions" && !["pending", "held"].includes(r.moderation_status)) return;
  const notesLabel = el("label", a("Review notes", "审核备注")),
    notes = document.createElement("textarea");
  notes.id = "review-notes";
  notes.maxLength = 4000;
  notesLabel.append(notes);
  box.append(notesLabel);
  const names = kind === "reports" ? ["status"] : kind === "incidents"
    ? [
      "title",
      "description",
      "date",
      "date_text",
      "date_precision",
      "city",
      "state",
      "longitude",
      "latitude",
      "location_precision",
      "bias_status",
      "legal_status",
      "source_urls",
      "publication_status",
    ]
    : [
      "title",
      "description",
      "organizer",
      ...(kind === "submissions"
        ? ["organizer_contact", "submitter_contact"]
        : []),
      "action_type",
      "format",
      "start_datetime",
      "end_datetime",
      "timezone",
      "city",
      "state",
      "public_location",
      "longitude",
      "latitude",
      "official_url",
      "related_incident_id",
      "event_status",
      ...(kind === "events"
        ? ["publication_status", "start_date", "time_precision"]
        : []),
    ];
  const options = {
      action_type: [
        "March",
        "Rally",
        "Vigil",
        "Memorial",
        "Petition",
        "Fundraiser",
        "Community Forum",
        "Other",
      ],
      format: ["In person", "Online", "Hybrid"],
      event_status: ["scheduled", "changed", "cancelled", "completed"],
      publication_status: ["draft", "published", "archived"],
      status: ["pending", "resolved", "dismissed"],
      date_precision: ["day", "month", "year", "unknown"],
      time_precision: ["minute", "day"],
      location_precision: [
        "city",
        "neighborhood",
        "public_site",
        "site",
        "street",
        "region",
      ],
    },
    inputs = new Map(),
    fieldset = el("fieldset", "");
  fieldset.append(
    el(
      "legend",
      a(
        "Edit record. Dates and times retain their known precision.",
        "编辑记录，保留已知日期和时间精度。",
      ),
    ),
  );
  for (const key of names) {
    const l = el("label", label(key)),
      input = document.createElement(
        options[key]
          ? "select"
          : ["description", "source_urls"].includes(key)
          ? "textarea"
          : "input",
      );
    input.dataset.field = key;
    if (options[key]) {
      for (const v of options[key]) {
        const o = el("option", term(v));
        o.value = v;
        input.append(o);
      }
    }
    if (["longitude", "latitude"].includes(key)) {
      input.type = "number";
      input.step = "any";
    }
    input.value = Array.isArray(r[key]) ? r[key].join("\n") : r[key] ?? "";
    l.append(input);
    fieldset.append(l);
    inputs.set(key, input);
  }
  box.append(fieldset);
  const save = el("button", a("Save edits", "保存修改"));
  save.onclick = () =>
    action(async () => {
      const patch = {};
      for (const [key, input] of inputs) {
        patch[key] = key === "source_urls"
          ? input.value.split("\n").map((v) => v.trim()).filter(Boolean)
          : ["longitude", "latitude"].includes(key)
          ? input.value === "" ? null : Number(input.value)
          : input.value || null;
      }
      await rpc("admin_edit", {
        p_kind: kind,
        p_id: recordId(r),
        p_patch: patch,
        p_notes: notes.value,
        p_expected: r.updated_at || r.submitted_at,
      });
      await load();
      status("saved");
    });
  box.append(save);
  if (
    kind === "submissions" && ["pending", "held"].includes(r.moderation_status)
  ) {
    for (
      const [decision, en, zh] of [["approve", "Approve", "批准"], [
        "reject",
        "Reject",
        "拒绝",
      ], ["hold", "Hold", "暂缓"]]
    ) {
      const b = el("button", a(en, zh));
      b.dataset.decision = decision;
      b.onclick = () =>
        action(async () => {
          if (
            !confirm(
              a(en, zh) + ": " + r.title + "? " +
                a(
                  "Save edits first; unsaved changes are not included.",
                  "请先保存修改，未保存的内容不会用于审核。",
                ),
            )
          ) return;
          await rpc("admin_review", {
            p_id: recordId(r),
            p_decision: decision,
            p_notes: notes.value,
            p_expected: r.updated_at,
          });
          await load();
          status("reviewed");
        });
      box.append(b);
    }
  }
  if (kind === "events") {
    for (
      const [en, zh, patch] of [["Cancel", "取消活动", {
        event_status: "cancelled",
      }], ["Withdraw", "撤下活动", { publication_status: "archived" }]]
    ) {
      const b = el("button", a(en, zh));
      b.onclick = () =>
        action(async () => {
          if (!confirm(a(en, zh) + ": " + r.title + "?")) return;
          await rpc("admin_edit", {
            p_kind: kind,
            p_id: recordId(r),
            p_patch: patch,
            p_notes: notes.value,
            p_expected: r.updated_at,
          });
          await load();
          status("saved");
        });
      box.append(b);
    }
  }
}
function bind() {
  $("#admin-language").onclick = () => {
    const old = selectedRecord,
      values = [...document.querySelectorAll("[data-field]")].map(
        (e) => [e.dataset.field, e.value],
      ),
      notes = $("#review-notes")?.value,
      query = $("#admin-search").value,
      filter = $("#admin-filter").value;
    language = language === "en" ? "zh" : "en";
    localStorage.setItem("ava:admin-language", language);
    shell();
    if (identity?.role) {
      setupWorkspace();
      $("#admin-search").value = query;
      $("#admin-filter").value = filter;
      render();
      if (old) {
        edit(old);
        for (const [k, v] of values) {
          document.querySelector(`[data-field="${k}"]`).value = v;
        }
        if ($("#review-notes")) $("#review-notes").value = notes || "";
      }
    }
  };
  $("#login").onsubmit = (e) => {
    e.preventDefault();
    action(async () => {
      const f = new FormData(e.target),
        { data, error } = await client.auth.signInWithPassword({
          email: f.get("email"),
          password: f.get("password"),
        });
      if (error) throw error;
      e.target.reset();
      account = data?.user?.email || "";
      identity = await rpc("admin_identity");
      if (!identity?.role) throw Error("Authenticated but unauthorized");
      kind = identity.role === "data_editor" ? "incidents" : "submissions";
      submissionView = "pending";
      offset = 0;
      await load();
    });
  };
  $("#signout").onclick = () =>
    action(async () => {
      await client.auth.signOut();
      location.reload();
    });
  $("#admin-search").oninput = () => { if (kind === "submissions") offset = 0; render(); };
  $("#admin-filter").onchange = () => { if (kind === "submissions") offset = 0; render(); };
  $("#refresh").onclick = () => action(() => load());
  $("#more").onclick = () =>
    action(async () => {
      offset += 100;
      if (kind === "submissions") render();
      else await load();
    });
  $("#previous").onclick = () =>
    action(async () => {
      offset = Math.max(0, offset - 100);
      if (kind === "submissions") render();
      else await load();
    });
  $("#batch").onclick = () =>
    action(async () => {
      const ids = [...selected];
      if (!ids.length) {
        status("select");
        return;
      }
      const notes = prompt(
        a("Review notes for selected records", "选中记录的审核备注"),
      );
      if (
        !notes ||
        !confirm(
          a("Approve exactly these records?", "确认批准以下记录？") + "\n" +
            ids.map((uuid) =>
              rows.find((r) => recordId(r) === uuid)?.title || short(uuid)
            ).join("\n"),
        )
      ) return;
      let done = 0;
      try {
        for (const uuid of ids) {
          const r = rows.find((r) => recordId(r) === uuid);
          await rpc("admin_review", {
            p_id: uuid,
            p_decision: "approve",
            p_notes: notes,
            p_expected: r.updated_at,
          });
          done++;
        }
      } finally {
        await load();
        status(
          a(
            `Approved ${done}/${ids.length}. Each record is a separate transaction; refresh before retrying.`,
            `已批准 ${done}/${ids.length} 条。每条独立事务，重试前请刷新。`,
          ),
        );
      }
    });
  $("#roles").onsubmit = (e) => {
    e.preventDefault();
    action(async () => {
      const f = new FormData(e.target);
      if (
        !confirm(
          a("Confirm role change for account ", "确认变更账号角色 ") +
            short(f.get("user")) + "?",
        )
      ) return;
      await rpc("admin_set_role", {
        p_user_id: f.get("user"),
        p_role: f.get("role") || null,
        p_notes: f.get("notes"),
      });
      await load();
      status("role");
    });
  };
}
shell();
try {
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!key?.startsWith("sb_publishable_")) {
    throw Error("Publishable Key required");
  }
  client = createClient(
    normalizeProjectUrl(import.meta.env.VITE_SUPABASE_URL),
    key,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    },
  );
  client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      identity = null;
      $("#workspace").hidden = true;
      $("#login").hidden = false;
    }
  });
} catch (e) {
  lastDiagnostic = e.message;
  $("#diagnostic").textContent = lastDiagnostic;
  status("error");
  $("#login").hidden = true;
}
