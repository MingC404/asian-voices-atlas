# Phase 4：本地交付与手动启用步骤

本轮未写远程数据库、未 push、未部署、未开放公众提交或纠错。2026-12-09 只读 API 验证：公开 incidents 1 条、events 0 条，均 HTTP 200；待审及纠错表均 HTTP 401 / 42501。匿名无法看到私有草稿，不能从这次查询推断所有草稿状态。

## 已实现与文件

- `src/layout.js`、`styles/phase4.css`：64px Header 内 Georgia 衬线 AVA + 小字号全称，其余保持 sans-serif；地图及图例、卡片中的 Action 全部改蓝色圆形。
- `src/atlas-map.js`：红蓝圆点、聚合、选中态，新增警区填色/边界图层、点击统计、同坐标重叠列表；未移动原始坐标。
- `src/statistics.js`、`public/data/statistics/`：Memory 的 Incidents/Statistics 子视图；独立警方统计、78 警区地图、年份/日期/罪名分类筛选、动态图例、键盘可用的警区列表、加载/失败提示。
- `src/app.js`、`filters.js`、`i18n/ui.js`、`records-view.js`：Action 默认 Active（Upcoming + Ongoing），仍可查看 Past、All、Cancelled；日期精度保持，已结束 Action 不转 Memory。不知道结束时间的行动不永久 ongoing。
- Census Gazetteer 2025 ZCTA 导航：33,791 个代表点，五位数字查找。ZCTA 是 Census 统计区域、不是 USPS 投递 ZIP 边界；未匹配会明确提示。本轮仅导航，不过滤个案、不判断城市代表点的 ZIP 归属、不把整警区数量当 ZIP 内数量；尚未实现 ZCTA 多边形与警区交集分析。
- `admin.html`、`src/admin.js`、`styles/admin.css`、`vite.config.js`：多入口静态构建；独立账号密码登录、按角色菜单、Pending/Approved/Rejected/Held、纠错、正式活动、档案、角色及审计历史。
- 后台支持分页（100 条/页）、当前页搜索/状态过滤/待审计数、未来活动优先、当前页疑似重复提示、来源链接、表单编辑、审核备注、Approve/Reject/Hold、明确选中 ID 后确认批量批准、取消/撤下正式活动。批量逐条事务，部分失败时已成功项保留，必须刷新核对；不是整个批次单一事务。
- `supabase/migrations/202612090003_admin.sql`：实时角色授权、安全 RPC、不可变私有审核日志、版本冲突检查、Held 状态；允许已确认完成的 curated Action 主办方未知。公众提交仍要求主办方及精确开始时间。统计资源为静态已审查汇总，不向数据库添加匿名写权限。
- `scripts/data/phase4_statistics.py`、`phase4_publication.py`：可复现资源和明确 ID 的发布建议；`tests/phase4.test.js`、`tests/browser/phase4.spec.js` 新增验证。

## 统计来源、版本和限制

来源：[NYPD Hate Crimes](https://data.cityofnewyork.us/d/bqiq-cu78)、[DCP Police Precincts](https://data.cityofnewyork.us/d/y76i-bdw7)、[DCP 元数据 PDF](https://s-media.nyc.gov/agencies/dcp/assets/files/pdf/data-tools/bytes/nypp_metadata.pdf)、[Census Gazetteer](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html)。

本地原始 NYC 快照重新计算：4,575 行、4,217 个唯一 complaint ID；ANTI-ASIAN 423 行、381 个唯一 ID。按警区、年份、月份、罪名建立聚合单元，确认 381 个唯一 ID 没有跨单元重复计数。78 个边界编号，未匹配警区 0。原始投诉不含案件经纬度；公开包仅有聚合单元，没有投诉 ID、逮捕信息或推导出的案件坐标。质量报告 `data/statistics/phase4_quality.json` 保留 SHA-256、边界源更新时间及缺失年份。

在线 DCP 元数据 PDF 标注 26D（创建 2026-10-23、发布 2026-11-16）；API 边界快照更新时间另外记录，不能假定 API 和 PDF 完全同步。原始元数据及边界缓存在被忽略的 `data/raw/phase4_*`。DCP 声明向公众免费提供、仅供信息用途、不担保准确性/适用性。本轮使用现行边界归属历史投诉，不重建历史警区。

2017 年缺失必须显示 Missing，不能当零；已观测年份中某警区为零表示“此快照无匹配记录”，不表示实际没有伤害。2015/2016/2018 早期记录稀疏；2026 仅至9月。日期筛选按投诉年份/月纳入整月，不虚构日级精度。地图数量是警方偏见分类投诉记录，不是司法定罪、全部受害人数或真实风险；不与个案数量相加。

Stop AAPI Hate 州/县 XLSX 已在 Phase 3 检查：自报汇总、类别可重叠、与警方统计不同。尚未核实足够明确的地图再分发许可，未启用全国图层；选择器明确禁用，保留独立数据源扩展接口，没有将其与 NYPD 相加。

## 第一次启用管理员后台

1. 在 Supabase SQL Editor 以 postgres 执行 `supabase/migrations/202612090003_admin.sql`。前提：001、002 已执行；不要重跑旧建表迁移。本轮没有替你执行任何远程 SQL。
2. 在 Authentication > Users 用 Add user 创建你自己的独立账号，或使用已有 Auth 账号；保存其 UUID。按 Supabase 的账号创建方式确认邮箱；后台当前使用密码登录，不提供注册、密码重置或邀请回调页面。
3. 打开 `supabase/bootstrap_owner.sql`，仅替换 `REPLACE_WITH_AUTH_USER_UUID`，再在 SQL Editor 执行。这是一次性引导，已有 Owner 时会拒绝，不会静默覆盖角色。
4. 本地访问 `http://127.0.0.1:5173/asian-voices-atlas/admin.html`（若 Vite 使用其他端口，以终端实际端口为准）。使用该账号密码登录；此时只需项目 Publishable Key，所有角色/审核在数据库内校验。会话仅保存在内存，刷新需重新登录。
5. 若登录成功但提示未授权，检查 Auth UUID、003 是否执行、staff_roles 中的角色；不要扩大表权限或把高级密钥放入环境变量。

## 第二位审核员与权限

Owner 在 Supabase Authentication > Users 中创建或邀请第二个独立账号，取得 UUID，然后在后台 Owner 的角色表单填写 UUID、Moderator 和原因并确认。若使用邮件邀请，先配置 Supabase SMTP/邮件限制及账号设密流程；本轮没有在浏览器调用 Auth Admin API，也没有实现自动发送邀请。邀请/账号创建暂需 Owner 在 Supabase Auth 操作，日常审核不需要审核员访问 Supabase Dashboard。

- Owner：角色授予/撤销、社区审核、档案编辑、审计。
- Moderator：社区提交、活动、纠错审核、审计；不能管理角色或编辑 Memory。
- Data Editor：Memory 编辑、审计；不能审核社区提交或提权。统计数据仍通过来源级离线脚本和质量检查更新，本轮没有统计文件上传后台。
- Public / 普通已登录用户：没有私有数据或管理权限。

所有后台 RPC 只允许 authenticated 执行，且每次由 auth.uid() 查询私有 staff_roles，不使用用户可修改 metadata 或 JWT 自报角色。共享事务锁让角色撤销和审核操作串行化。私有表无匿名/已登录用户直接表权限，RLS 开启。旧 review_event_submission 仍只允许 postgres，新的窄接口在校验角色后调用它。日志与操作同事务；普通审核员无修改/删除日志能力。最后一个 Owner 不允许通过后台撤销。

## 日常审核

打开 submissions，用状态和搜索找到记录，点击标题查看全文、来源及字段。Open Source 核实后修改表单、填写备注并 Save edits；保存后重新打开最新记录再批准，避免把未保存修改误认为已批准。Approve / Reject / Hold 均需要备注和确认。Held 可继续编辑和审批，Rejected 保留历史。重复批准返回同一正式活动 ID，原始提交与正式表关联在一个事务内完成。

events 中可编辑已发布活动、Cancel 或 Withdraw（archived）；不会删除历史。修改使用 updated_at 版本校验，另一位审核员已编辑时拒绝覆盖并提示刷新。reports 中处理纠错状态，audit 中查看操作人、对象、时间、前后记录和备注。日志可能包含私有提交，只供授权人员使用。

## 批量发布准备

- 明确逐条清单：`docs/phase4-publication.md`、`data/curated/phase4_publication_manifest.json`。
- 手动执行 SQL：`data/curated/phase4_publish_selected.sql`，前提 001+002。本轮未执行。
- 建议 14 条 Memory + 3 条 Action；1913 土地法及 Navroze Mody 两条暂缓补充原始法律/独立佐证。建议不代表已获得用户批准。
- Jacky Jie Cai Liang 案重查 12月7日起诉、12月8日 Documented 与12月9日 AP 跟进；保留指控/判决及动机未明的区分，不保存未成年人身份。12月14日或之后执行前必须重查。已有草稿的旧版法律描述若不同，不会自动覆盖。
- 游行 AP 报道明确 Susan Zhuang 为主办方之一，CAIPA 是参与方；允许日期级 Past 行动，时间未知不补成零点，坐标仍为空。
- SQL 按具体 ID 插入缺少的记录并仅发布完全匹配基线、未编辑的 draft；ON CONFLICT DO NOTHING，不覆盖已发布记录、人工内容或社区数据。已有相同 ID 但不同内容会跳过，即使本轮准备了较新的来源；应人工核对，不要强制全表 UPDATE。

## 测试边界与部署

本地 PGlite 验证完整迁移、角色拒绝、撤权、重复批准、Held、非法 URL、审核字段注入、私有审计、明确批量 SQL 重复执行和人工编辑保护。PGlite 为本地单数据库连接，并不构成两个真实 PostgreSQL 会话并发竞争验收；真实 Auth、两个审核员同时审批、邮件、RLS 云端部署及跨浏览器真实写入尚未执行。

最终回归：25 项 JavaScript/本地数据库测试、11 项 Chrome/Edge 浏览器测试通过，`npm run build` 成功；另复核统计地图截图，确认警区填色实际渲染。生产包包含两个 HTML 入口。原有 MapLibre 大包提示仍为非阻断警告。

真实 Live 浏览器复核通过：显示 1 matching records、提交入口 Closed、pageerror 为空。此检查没有调用 Auth 登录或任何写接口。

浏览器统计测试使用真实静态聚合资源；管理员登录/审核交互使用模拟 Auth/RPC，不能称为真实云端审核成功。真实云端只做只读 API 检查。公众 Edge/Turnstile/Worker 提交安全验收仍未完成，入口保持关闭。

GitHub Pages 下一步：完成用户手动 SQL、Owner 设置及隔离环境云端权限验收后，构建产物同时包含 index.html/admin.html；项目路径固定 `/asian-voices-atlas/`，不依赖服务器 history fallback。配置 Auth 的 Site URL/Redirect URLs 为正式 HTTPS 路径，并限制允许来源。不要在静态产物中加入高级密钥。MapLibre 包体积提示仍存在；本轮没有部署。邮件通知、跨全库重复检测/搜索、全库待审汇总、统计上传后台与全国地图列为后续扩展。
