# Phase 3 交付、验证与下一步

本次全部变更位于本地工作区。没有执行远程迁移、导入或发布，没有 push 或部署，公众提交与纠错继续关闭。已有真实 `.env.local` 连接信息和 Live 模式未改动。Live 的数据库仍为空时，正常显示 0 条记录；候选研究内容不会暗中代替实时数据库。

## 1. 视觉与交互

- 背景 #F2F3F5、白色面板、#D5D8DE 边框、#17191C 文字、#69717D 次要文字；Memory #F00024 红圆，Action #002FA7 蓝菱形。Memorial/Vigil 均属于 Action，无金色图层。
- 64px Header，仅保留完整项目名与导航；删除星形、重复缩写、宣传标题、衬线字体和侧栏底部重复链接。采用系统 sans-serif/中文系统字体，不再请求 Google Fonts。
- 340px 桌面侧栏，Filters 默认折叠。普通桌面默认至少 3 条完整记录可见，1280×720 演示截图约 4–5 条。Memory 模式隐藏活动形式和状态筛选；Action 优先排列 Upcoming，Past 仍保留。
- 下划线选项卡支持方向键、Home/End、焦点与 aria-selected；详情在侧栏中替换列表，提供返回、来源、法律/动机分项、Copy Link 和双向关联，不遮挡地图中心。
- 默认全国视图，不自动选中；US/NY 导航保留。道路与次要标签弱化。纯 Memory 聚合红色、纯 Action 聚合蓝色菱形，混合聚合用红/蓝两个数字表达构成，不把所有聚合画成同一灰色圆。
- Live 状态缩为侧栏小字，显示已发布记录数和最近读取时间；Demo 有显著虚构声明和逐行标识。关闭的提交按钮明确标注状态，但可打开预览。
- 英/中文覆盖导航、按钮、筛选、表单、预览、错误和来源字段标签；没有给未审核的案件内容批量添加机器翻译。已有中文内容的展示会提示编辑译文不是来源机构官方表述。

## 2. 文件范围

| 文件/目录 | 变更 |
| --- | --- |
| `src/app.js`, `layout.js`, `atlas-map.js`, `records-view.js`, `i18n/ui.js` | 新的模块化界面、地图表现、分享与关联 |
| `src/main.js`, `map.js`, `sidebar.js` | 保留入口/导出兼容，旧重复逻辑移入上述模块 |
| `src/styles/main.css`, `index.html` | 完整冷灰红蓝视觉、字体、Header、布局和元信息 |
| `src/submission.js`, `corrections.js` | 保留安全逻辑并补充界面翻译和明确关闭状态 |
| `src/services/records.js`, `data.js`, `filters.js` | 日期精度、当地时间、状态、搜索及可选 schema 元数据读取 |
| `data/source_catalog.csv`, `data/curated/source_catalog.json` | 10 个优先调查来源的机器可读目录 |
| `data/raw/` | 被忽略的原始快照、XLSX、PDF、Gazetteer；仅 README 进入版本管理 |
| `data/staging/` | 人工整理候选 JSON、生成的 CSV、来源访问记录 |
| `data/curated/` | 16 条个案、2 条行动的待审 JSON/CSV、两份 draft 导入 SQL、质量报告与来源链接状态、城市代表点引用 |
| `data/statistics/` | NYC 年度/类别/警区表、缺失与去重报告，独立 FBI 摘录/发布汇总 |
| `scripts/data/` | Python 标准库下载、清洗、目录输出、验证及导入生成工具 |
| `supabase/migrations/202612090002_archive_metadata.sql` | 可选、最小增量日期/多来源字段迁移；不改授权、RLS 或审核函数 |
| `tests/archive.test.js`, `tests/browser/phase3.spec.js` | 日期、SQL 兼容/幂等/隐私、分享、布局、关联及双语测试 |
| `tests/browser/`, `playwright.config.js`, `scripts/test-server.js` | 适配新交互，测试端口 5204/5205，使用假地址拦截请求 |
| `docs/data_sources.md`, `data_collection_log.md`, `data_dictionary.md` | 来源能力和限制、逐条审核清单、字段与流程定义 |
| `README.md`, `.gitignore`, `package.json` | 操作入口、raw 忽略规则、可复现命令 |

未覆盖 `public/data/` 的原有 Demo 数据，也未更改 Phase 2 Edge/Worker 服务端授权、限流、Turnstile 与管理员审核实现。

## 3. 来源调查实际结果

完整字段、年份、方法、空间精度、更新频率、许可限制和访问状态见 [数据源目录](data_sources.md) 与 `data/source_catalog.csv`。成功访问和成功下载分开记录：

- **NYC Open Data / NYPD**：元数据和完整 JSON 下载成功，脚本再次下载复现了相同记录数。
- **FBI**：CDE 页面空壳和 2025 官方 PDF 下载成功；2019 Table 1 通过研究浏览器读到真实表头和 Anti-Asian 行。最新逐案原始数据、API schema 尚未下载/验证，不能宣称全国微观数据处理已完成。
- **DOJ**：当前 2024/2025 汇总 HTML 可读，是 FBI 数据的再呈现，不独立相加。
- **Stop AAPI Hate**：官方说明、数据字典、2020–2024 州/县 XLSX 下载成功，已用 ZIP/XML 检查首张表真实列名。州表 24 列、县表 26 列；类别可以重叠，All + online 不可强行定位。
- **AAF**：Hope Against Hate 项目评估页面可访问；它是项目/反馈报告，不是逐案警务数据，也未验证公开微观表结构。
- **Advancing Justice AAJC**：正确 anti-asian-hate 页面与 Stand Against Hatred 可访问；初试的 /stand-against-hatred 路径返回 404，未拿它当数据源。社区叙述不能自动作为已核实刑事案导入。
- **National Archives**：两份法律/行政文献页面可读，日期和原始档案引用已核对。
- **Densho、Library of Congress**：研究浏览器/索引可核对文章，直接机器请求返回 403；未绕过访问限制或假称已下载整个档案。
- **California OpenJustice**：仪表板只取得 JS 页面；数据下载入口最终跳到登录页。未下载 CSV，因此覆盖年份、反亚裔原始类别和字段 schema 仍标注未核实。
- **Census Gazetteer 2025（辅助定位来源）**：ZIP 下载并解析成功，仅提取涉及城市的代表点。代表点四舍五入至 0.01 度，不能当作案件地址或历史边界。

部分 AP、Densho、LOC 直接链接受反爬限制；这与研究浏览器中能读取到来源正文/索引不是同一种访问状态。详见 `data/staging/source_access.json` 和 `data/curated/source_link_status.json`。许可未明确核实的项目标记待确认，不因为 HTTP 200 就推断可以自由再发布。没有镜像新闻全文、图片或私人社区叙述。

## 4. 第一批内容与核实范围

| 体系 | 候选数量 | 核对核心事实 | 人工批准发布 |
| --- | ---: | ---: | ---: |
| 历史事件 | 10 | 10 | 0 |
| 2020 年以来近期个案 | 6 | 6 | 0 |
| 社区行动 | 3 | 2 | 0 |

16 条个案包括制度性排斥、强制迁移、群体暴力和个体暴力，分类不互相替代。历史记录涵盖洛杉矶、排华法案、Rock Springs、Tacoma、Bellingham、加州土地限制、9066 号令、Manzanar、Vincent Chin 和 Hoboken 的 Navroze Mody 案。近期首批包括 Midland、Yao Pan Ma、Vilma Kari、Christina Yuna Lee、Bloomington 公交袭击和梁杰财案。

2 条可进入待审导入的行动是 CAMLA 2020 线上纪念活动、Stop AAPI Hate Action 2026 年 12 月 7 日公开倡议声明（Other，不伪装为请愿或集会）。CAIPA 参与的 12 月 5 日游行暂缓：参与者不等于已证实主办方，不能补造主办方或开始时间。没有找到并录入经最新核实的 Upcoming 活动，数量为 0。

source_verified 表示限定的基础事实已与引用来源核对，不等于人工批准、独立完整案卷/上诉检索或法律认证。少数记录只有一个强原始来源，第二来源与后续司法进展仍需补充。近期 6 条是高质量初批，尚未达到 20–50 条目标，不能说全国个案收集已完整。

梁杰财案区分 11 月 25 日袭击、12 月 4 日死亡和随后报道的起诉升级；起诉是指控，不是判决。未把族裔或社区反应当成已认定的偏见动机。12 月 14 日及后续庭审需要再次核查。未保存未成年嫌疑人身份、私人地址或参与者资料。

## 5. NYC 与 FBI 的实际字段及结果

NYC 完整快照：4,575 行，4,217 个唯一 `full_complaint_id`；`ANTI-ASIAN` 为 423 行、381 个唯一 complaint ID。重复 complaint ID 超出唯一量的行有 358 行；所检查年份、动机、罪名、警区属性在同 ID 内没有冲突。`arrest_date` / `arrest_id` 各缺失 2,569 行，其余 12 个公开字段在此快照未缺失。

真实字段为 complaint ID、complaint year、month、record create date、complaint precinct、patrol borough、county、law category、offense description、PD description、bias motive、offense category、arrest date/ID。没有案件经纬度。record_create_date 是建档时间，不能伪装成案发日期。

实际年份值为 2015、2016、2018–2026，早期零散记录不代表完整覆盖；2017 没有行不代表没有案件。2026 最大月份为 9，不能与全年新闻/司法个案直接比较。去重后 Anti-Asian 年度数见 CSV（2019–2026：2、29、134、83、52、39、24、18），这是此快照的官方投诉统计，不是地图个案数量或危险程度。

FBI 实读的 2019 Table 1 是全国按 Bias motivation 汇总的 Incidents、Offenses、Victims、Known offenders；Anti-Asian 对应 158、205、215、153。2025 静态年度发布的高层汇总另存 CSV，记录 10,881 incidents、13,026 offenses 等指标；其仇恨犯罪人口覆盖率为 95.3%。它们不是最新修订后的同一逐案时间序列；机构报告覆盖、未报告、零报告和趋势子样本限制均保留。没有把机构、县、警区或全国汇总转成精确点位。

## 6. 生成与重复执行

工具仅依赖 Python 标准库。开发环境实际使用 Python 3.14.2。Windows 的 `python` 若只是商店占位程序，可以使用已安装的 uv：

```sh
uv run --no-project --python 3.14 python scripts/data/nyc_hate_crimes.py --download
uv run --no-project --python 3.14 python scripts/data/source_catalog.py
uv run --no-project --python 3.14 python scripts/data/prepare_archive.py --download-places --check-links
uv run --no-project --python 3.14 python scripts/data/test_pipeline.py
```

NYC 脚本校验分页总行数，保存 SHA-256、源更新时间和缺失统计；城市定位取自官方 Gazetteer。候选字段检查、日期精度、URL 协议、来源名字/链接配对、经纬度范围、线上坐标、稳定 UUIDv5、重复身份和近似重复检查均已执行，本批无重复/近似重复。链接可达性不代替事实核实。没有把未知的日或小时填成 1 日或零点。

## 7. 候选文件与导入路径

- 个案候选：`data/staging/incidents_candidates.json` / `.csv`
- 行动候选：`data/staging/events_candidates.json` / `.csv`
- 已核对事实、待人工审核：`data/curated/incidents_review_drafts.json` / `.csv`，`events_review_drafts.json` / `.csv`
- 完整 draft SQL：`data/curated/import_review_drafts.sql`（16 个案 + 2 行动）
- 当前 Phase 2 schema 的替代 draft SQL：`data/curated/import_legacy_day_drafts.sql`（15 个案 + 1 行动）
- 质量与审核：`data/curated/quality_report.json`、`source_link_status.json`、`docs/data_collection_log.md`
- 官方统计：`data/statistics/nyc_anti_asian_annual.csv`、`nyc_anti_asian_offenses.csv`、`nyc_anti_asian_precincts.csv`、`nyc_quality_report.json`、两个 FBI CSV

所有导入使用显式列名、draft 状态、稳定 ID 和 `ON CONFLICT DO NOTHING`，没有 UPDATE、DELETE 或自动发布。不会覆盖已存在的用户或人工编辑记录；也不会自动把旧版导入更新为新版元数据。

## 8. Supabase 下一步（由你手动选择，当前未执行）

先审阅逐条清单、来源和疑点，再选择一条路径，**不要两份导入都运行**：

1. 推荐完整路径：在 SQL Editor 以 postgres 执行 `202612090002_archive_metadata.sql`，然后在你决定导入待审档案时执行 `import_review_drafts.sql`。新增字段允许年份/月级日期、日期级活动、多来源名称；不重新建表或删表，不改 RLS、授权及接收接口。
2. 保留现有 schema：只执行 `import_legacy_day_drafts.sql`。它排除无法表达的年份事件和日期级行动，绝不补造具体日期/时间。完整的审核信息仍在本地候选文件中。

导入后仍是 draft，Live 公开列表继续不显示这些记录，这是预期行为。只有你对具体记录完成审核、再次核查时效性之后，才按明确 ID 将 publication_status 改为 published。不要整表发布，不要把研究阶段的 source_verified 当成授权。没有为方便展示绕过匿名权限或启用提交。

## 9. 本地验证和限制

- JavaScript/数据库测试覆盖原有安全权限、时间/DST、重复审批、事务回滚，以及新增部分日期、两种 SQL 导入兼容、重复执行不覆盖、draft 不可匿名读取。
- Python 离线测试覆盖 ID、SQL 转义、纯 draft、线上坐标、候选验证、统计独立性和投诉去重；真实 NYC 下载脚本已运行两次，记录数一致。
- Chrome/Edge 回归覆盖新视觉、至少 3 条完整可见结果、地图联动、默认无选择、深链接/不存在提示、Copy Link、双向关联、手机、语言与表单预览、Live 失败不回退、写失败不假成功。
- 最终本地回归：22 项 JavaScript/数据库测试、4 项 Python 离线测试、8 项 Chrome/Edge 浏览器测试全部通过，`npm run build` 成功。浏览器跨用户审核流程使用 mock transport，并非远程写入验收。
- 真实 Live 空库只读检查：incidents/events 返回 HTTP 200、各 0 条；event_submissions/correction_reports 拒绝匿名读取（42501）。新版浏览器界面显示 0 matching records，不替换演示数据。没有执行新远程迁移或真实提交链路验收。

尚未完成全国最新微观统计、加州原始表下载/许可核查、更多近期 NY/NJ 个案、所有案卷及上诉历史、真实 Upcoming 公告和完整人工双语案情翻译。MapLibre 主包仍有非阻断体积提示。真实 Supabase/Edge/Turnstile/Worker 的写入与防滥用验收仍属后续工作，公众入口维持关闭。默认全国视图以美国本土范围展示，阿拉斯加/夏威夷仍可平移访问。
