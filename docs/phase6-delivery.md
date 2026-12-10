# Phase 6 本地交付

本轮未 push、未部署代码更新、未执行远程迁移或数据写入、未创建账号、未开放提交。正式库只读检查仍为 16 条 Memory、3 条 Action。两条私有表匿名读返回 42501；Worker 和 Edge HTTPS 提交入口均返回关闭状态 503。

## 界面与截图

侧栏约 340px，AVA 衬线大字、双语切换、底部提交按钮、可展开列表。Memory / Action 点击进入单一栏目，再点一次恢复两类；Reset 恢复默认和导航滚动位置。Memory 两个子图层仍独立控制。顶部计数按唯一记录计算，包含线上活动，独立于聚合/平移；动画约一秒，尊重减少动画偏好，无统计覆盖显示 No data。点位有简短悬停提示、滚动详情 Popup；移动端采用 Bottom Sheet。长 Popup 的屏幕越界问题已在定向测试中修复。

- [当前真实 Live 桌面](screenshots/phase6-live-desktop.png)：实际远程 16/3，公众提交关闭。
- [当前真实 Live 移动导航](screenshots/phase6-live-mobile-navigation.png)。
- [待发布数据本地预览](screenshots/phase6-release-preview.png)：本地拦截 API 预览 16/26，不代表已导入远程。
- [Memory Popup](screenshots/phase6-popup.png)、[移动端底部详情](screenshots/phase6-mobile-sheet.png)：本地待发布数据预览。测试服务的提交开关只用于拦截式测试，正式入口仍关闭。

## 数据与私密字段

52 条候选：23 条可发布，29 条暂缓；其中 19 条有来源坐标、1 条线上、1 条加拿大。既有 3 条与本批去重后预计共 26 条 Action；线上合计 3 条。3 条新增线下活动坐标未匹配，保留列表展示，不伪造坐标。Irvine 结束时间采用主办方最新 13:00；Richmond 使用 2026 年 BC 的 UTC−07 规则。没有把海报 52 条或设计图 55 条硬编码为公开活动数。

Memory 核对 16 条，4 条事实更新整合 Phase 5，2 条公共地点坐标升级。Fort Hamilton Pkwy 明确为 West End D 线、站号 60 / GTFS B13；另一个为 Manzanar NPS 公共遗址参考点。没有公开受害者私人住所，没有将城市中心重新标成精确地点。逐条来源及暂缓理由见 [数据清单](phase6-data-review.md)。

两个联系字段仅增加于 event_submissions，前后端及 SQL 均验证，Owner/Moderator 私有 RPC 可见；公开 events 无对应列。审批显式复制公开字段，不复制联系信息，公开文本含同一私密值时拒绝审批。审计快照移除联系列，Data Editor 只读取 Memory 编辑日志。人工审核仍须排除在公开描述/备注中误贴的私人信息。

## 文件与执行顺序

主要界面文件：`src/layout.js`、`src/app.js`、`src/atlas-map.js`、`src/records-view.js`、`src/statistics.js`、`src/counters.js`、`src/styles/phase6.css`、`src/i18n/ui.js`。服务与表单：`src/services/data.js`、`src/services/records.js`、`src/submission.js`、`src/admin.js`。后端：`supabase/functions/_shared/validation.js`、`timezone.js`、`tz-transitions.js`、`community-submit/handler.js`、`infrastructure/intake-worker.js`。

新增迁移：`supabase/migrations/202612090005_phase6.sql`。本地数据及工具：`data/staging/phase6_actions_poster.csv`、`phase6_actions_candidates.json`，`data/curated/phase6_*`，`scripts/data/phase6_actions.py`、`phase6_memory.py`、`build_phase6_migration.py`、`build_tz_rules.py`、`build-phase6-release.mjs`。测试：`tests/phase6.test.js`、`tests/browser/phase6.spec.js` 及更新的已有浏览器用例。

推荐授权后在 SQL Editor 一次运行 `supabase/release/phase6_release.sql`，已在本地 PostgreSQL 验证，包含 004、005、Memory、Cadman Plaza、23 条 Action。它是一次性的结构发布；后续数据单独批次可重复执行。Memory 基线冲突会回滚整批，避免覆盖人工修改。然后保持关闭状态部署现有 Edge 和 Worker 更新，再进行受保护真实验收。完整步骤见 [集中操作](phase6-operations.md)。

## 验证和上线边界

已完成：32 项 JavaScript/本地 PostgreSQL 测试、8 项 Python 测试；浏览器用例覆盖地图、栏目切换、列表、搜索、统计、ZIP、双语、移动端、XSS 安全渲染、模拟审核与跨浏览器共享、计数、缺失覆盖和 Popup 边界。缺陷修复后定向重跑相关用例。`npm run build` 成功；敏感信息扫描无问题，`.env.local` 被忽略、无大于 5MB 文件。构建仍有 MapLibre 主包体积警告，未为此扩展架构。

本地 PostgreSQL 已执行集中发布、重复数据导入、私密联系字段修改/审批、审计脱敏与 Data Editor 隔离；这些不是托管 Supabase 的真实写入验收。浏览器提交/审核用例拦截 API，不是真实 Turnstile 或云端审批。

尚未完成：托管数据库运行 004/005、真实 CAPTCHA/Siteverify、受保护 Worker → Edge → pending 写入、真实管理员审批/双账号并发、云端限流与故障恢复、正式 Pages 访问。正式开放前必须完成关键项目。复用现有项目/Widget；测试凭证、临时开关、限定写入与清理都等待授权，不新增第二个 Supabase 项目。

Pages 最少手动操作：GitHub Settings → Pages 选择 GitHub Actions；必要时登录现有 GitHub/Cloudflare/Supabase 账号、允许 Widget 测试 hostname 并完成可见挑战。授权后 CLI 可完成其余变量配置、部署与 push；工作流目前手动触发、双 HTML 入口、强制关闭公众提交。未验收通过不得改为开放。
