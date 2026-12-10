# Phase 5 本地交付、云端部署与上线剩余事项

检查日期按 America/New_York：2026-12-09。生产公众提交一直关闭；未 push、未部署 GitHub Pages、未执行远程 migration、未导入或修改正式记录、未创建测试账号。

## 1. 云端已完成

- Chrome OAuth 授权后，以 CLI 部署 `ava-intake`：https://ava-intake.asian-voices-atlas.workers.dev 。用户已在 Cloudflare Dashboard 设置与 Edge 相同的 HMAC Secret；开发工具没有读取该值、生成替代值或覆盖它。
- Worker 非秘密配置为生产 Origin `https://mingc404.github.io`、现有项目 Publishable Key、`/functions/v1/community-submit`，开关 false。本地 `.env.local` 已填真实 Worker endpoint，前端开关 false。
- Supabase `community-submit` 部署成功，指定共享 `supabase/functions/deno.json` import map，`supabase/config.toml` 保持 verify_jwt=false。未运行 db push。
- 后端只读启动诊断 `readiness.js` 识别 AVA_SERVER_KEY 为新版 `secret`，当前 SDK 2.120.0 对私有 event_submissions 的零行 HEAD 查询成功。日志只含类别、ok/failed 和错误代码，不含 key、JWT payload 或业务行。未测试该 Key 的实际 INSERT，不把读取成功称为写入验收。
- Worker HTTPS 正常、提交请求503；Edge 带生产 Origin 及无 Origin 直连均503，提示关闭且未保存。未使用有效 payload、签名或验证码触发生产写入。
- 只读 API 返回 16 条 Memory、3 条 Action；待审/纠错表匿名401/42501。SQL SELECT 确认四张业务表 RLS 均开启、匿名 INSERT/私有 SELECT/审核权限均 false，authenticated 无旧高级审核函数执行权、无审计日志修改权；角色表有1位 Owner。
- Owner 真实后台登录此前由用户确认成功。本轮新界面登录/审核用模拟接口回归；没有索取 Owner 密码、冒用 CLI 身份当作后台 Auth 会话或宣称新 UI 真实登录已经复测。

## 2. 界面与语言

- `src/layout.js`、`app.js`、`statistics.js`、`atlas-map.js`：移除 Both UI，Memory/Action 各自 aria-pressed 开关，默认同时开启，可同时关闭只留底图。下划线、AVA 刊头、红蓝圆形和可访问文字保留。
- Memory 个案点与警方面默认叠加，可分别关闭。面图层先添加，在 POI 下方；个案列表计数与警方投诉计数/来源/图例独立，官方统计不是 Demo 个案的补位数据。
- 默认全国，不因统计加载自动跳纽约；用户选择邮编或有结果的筛选后再定位。Action 默认 All，保留 Active/Past/Cancelled；历史行动不转入 Memory。
- `src/i18n/ui.js`、`record-translations.js`、`data/curated/editorial_zh*.json`：界面和动态统计按单一语言显示，包含 ZIP 说明、错误、图例、筛选和后台。19 条现有公开记录准备了编辑译文；人名保留来源中的英文，不猜测中文姓名。译文逐字段匹配原始文本，源文变化后不套用旧译文，已有人工译文优先。不是来源机构官方译文。
- `src/admin.js`、`styles/phase5.css`：独立语言偏好，语义化栏目名、选中导航、页面计数、前后分页、空列表、审核备注和记录详情。主界面显示账号邮箱及角色，不显示完整 UUID；技术字段和完整日志快照放入折叠诊断。人员授权表单只在 Team & Roles 显示。保留所有服务端授权及版本检查。
- 搜索和后台计数仍按当前页，未扩展全库检索，避免增加上线前范围。DB 批准事务、日志和撤权机制未因视觉修改而放松。

## 3. Memory 安全增量更新

新工具 `scripts/data/memory_incremental.py` 默认仅离线生成 SQL。流程：来源级注册表 + 逐条已核实证据 → 稳定 UUIDv5 → 去重/长度/URL/坐标/日期精度/独立法律与动机字段检查 → published payload；失败记录写异常报告，不进入发布SQL。不再要求常规 Memory 逐条在后台 Approve。来源在白名单不等于事实自动成立，每项必须有 fact_check_notes、核实日期及 verified 状态。

一次性可选设置：`supabase/migrations/202612090004_memory_import.sql`，**未在远程执行**。建立私有导入基线/修改历史、仅 postgres 可执行的 import_verified_memory；不开放匿名写入、不改变 Action 人工审核。后续每批数据不需要 migration。已有记录要求完整初始基线或上次导入后的完整状态完全一致，检测人工/并发修改、撤下记录及来源类型冲突后跳过；不强制覆盖。重复相同批次不新增记录/历史，修改及历史同事务。过期的待复查证据在 SQL 执行时也被拒绝。

本批准备：

| 记录 | 增量 |
|---|---|
| Jacky Jie Cai Liang | Phase4 已核实的 Documented 12/8、AP 12/9 后续来源及带日期的起诉限定；不确立种族动机。12/14及以后执行前必须重新核查 |
| California Alien Land Law | 美国国务院 Office of the Historian 收录的原始1913年第113章法条，批准日1913-05-19；将年份级记录提升为有出处的具体日期 |
| Navroze Mody | AALDEF 转载的独立历史报道，佐证1987-09-27及Hoboken；保留1991民事裁定的程序性限定，不补造刑事偏见认定 |

文件：`data/curated/phase5_memory_updates.json`、`phase5_memory_update.sql`、`phase5_memory_update.quality.json`。当前3项通过、0异常。完整公开记录基线为 `data/staging/phase5_public_snapshot.json`，无私有提交或管理员身份。

Cadman Plaza 单独更新：`data/curated/phase5_action_reference.sql`。NYC Parks Properties `B113A` 官方多边形最大外环面积质心，点在多边形内并检查舍入后仍在内部，结果 **[-73.99058, 40.69820]**。`cadman_reference.json` 保留来源/算法。文案明确公共活动参考点，不代表参与者或整条路线；两个线上行动保持空坐标。SQL 要求完整旧行匹配，已有编辑则跳过，并记录历史。均未在远程执行。

离线复现：

```sh
uv run --no-project --python 3.14 python scripts/data/phase5_updates.py
npm run data:memory
npm run data:translations
uv run --no-project --python 3.14 python scripts/data/test_memory_incremental.py
npm run data:memory:apply -- --project=YOUR_PROJECT_REF
```

最后一条默认 dry-run。实际执行必须另加 `--apply --confirm-project=同一个PROJECT_REF`，调用已授权 CLI 的明确 SQL 文件，不获取数据库密码、不读取高级密钥；本轮仅运行 dry-run。生产批量写入仍需用户授权。三条后续材料：[原始土地法](https://history.state.gov/historicaldocuments/frus1913/d723)、[Mody历史报道](https://www.aaldef.org/news/the-juggernaut-the-dotbusters-were-not-a-joke/)、[NYC Parks数据](https://data.cityofnewyork.us/d/enfh-gkve)。

## 4. 最小真实测试准备

详细方案见 `docs/phase5-acceptance.md`。只需一个临时/已有隔离 Supabase 项目、一个复用现有代码的测试 Worker、一个真实测试 Widget；不必再搭建 Cloudflare Access 或另一套应用。测试 Worker 的服务器访问密钥是独立门禁，不能只依赖 CORS。测试头不进入网页 JS/VITE 或第三方请求。

用户集中提供/确认：测试 Project Ref、测试 Widget Site Key；用户直接把测试 AVA_SERVER_KEY 和 Turnstile Secret 填测试 Edge Secrets；授权测试项目 migration、临时账号/角色、TEST 写入/审批/并发及清理。CLI 可完成其余批量配置和执行。生产项目不改开关或数据；本轮没有创建额外项目、测试账号或部署测试 Worker。

真实 Turnstile、跨网关签名、写入限流、pending→批准→另一浏览器、两个账号并发、撤权旧会话和故障注入仍需这一隔离验收，不能以 protected_test 或本地模拟替代。

## 5. Git 与 Pages 准备

- Git 根目录 `E:/MUSA/asian-voices-atlas`，用户确认 GitHub Desktop 当前选中同一目录。Desktop 历史中另有旧目录，不在本次修改范围。
- remote 为 `https://github.com/MingC404/asian-voices-atlas.git`。main 未有用户 commit，大部分文件为未跟踪；仅发现工具自动检查点引用，不等于正式分支提交。本轮未 commit、push 或改 remote。
- `scripts/preflight.mjs` 检查候选文件及可达检查点历史，匹配敏感凭据只报告路径，不输出值；检查 `.env.local` 忽略、bootstrap占位符、超过5MB文件。当前没有高级密钥匹配或超过5MB候选文件。该扫描是模式检查，不保证识别所有可能的私人信息；正式公开前仍需审阅候选数据/文档。
- `.gitignore` 保留 raw 缓存忽略，补充 `.wrangler/`、`.dev.vars*`、`supabase/.temp/`；不提交后台密钥、CLI登录凭据或本地env。Publishable Key和Site Key属于公开配置。
- `.github/workflows/pages.yml` 为未来手动 workflow_dispatch 模板，不随 push 自动部署，公众提交固定false；本轮未运行。构建输出 index.html 和 admin.html，Vite base `/asian-voices-atlas/`。
- 正式构建在 GitHub Repository Variables 设置 `VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY`、`VITE_TURNSTILE_SITE_KEY`、`VITE_SUBMISSION_ENDPOINT`。后端 Secret 绝不能配置成 VITE_*。`.env.local` 不上传，CI 不依赖本地文件。
- 关键隔离验收通过后，再授权初始 commit/push、GitHub Pages部署，配置对应 Auth/Turnstile 域名并进行正式 HTTPS 冒烟检查。公众开放是独立的最后步骤，需要再次明确批准三个开关及 Edge public mode，并重新构建前端；本轮不包含开放授权。

## 6. 验证记录与限制

本地 JavaScript/数据库、Python质量检查、Chrome/Edge浏览器回归及构建结果见最终交付报告。浏览器模拟数据不写云端；PGlite单连接重复审批不构成真实多连接并发测试。生产只做匿名读取、关闭响应、元数据权限 SELECT 和空结果后端读取。

最终完整回归：29项 JavaScript/本地数据库测试、8项 Python 质量测试、14项 Chrome/Edge 浏览器测试通过，`npm run build` 成功。另对最后的浅色面透明度和后台固定导航做定向浏览器复核。

真实 Chrome Live 只读复核通过：19条公开记录、独立381条警方投诉统计、中文译文、默认无选中、提交Closed；pageerror为空。匿名调用 admin_list/admin_review 均 HTTP401/42501。未对生产执行有效提交、审核或更新。

仍有非阻断 MapLibre 包体积提示。没有新增邮件通知、全国地图或其他非上线必需功能。现在可以进行隔离安全验收；在该验收完成前，不能宣称公众提交V1.0已完成上线。
