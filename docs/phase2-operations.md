# Phase 2：数据库、安全入口与人工审核手册

当前交付是本地代码和可执行迁移。没有修改远程数据库，没有部署 Edge Function/Worker，没有 push。`.env.local` 保留了已有真实 Project URL 和 Publishable Key（不在本文列出）；`.env.example` 无真实值。默认 `VITE_DATA_MODE=demo`、`VITE_PUBLIC_SUBMISSIONS_ENABLED=false`。本项目不需要普通用户注册。

## 1. 文件与连接配置

| 位置 | 用途 |
| --- | --- |
| `supabase/migrations/202612090001_community.sql` | 一次性、完整、带事务的迁移 |
| `supabase/functions/community-submit/` | 活动和纠错共用的安全接收接口 |
| `supabase/functions/_shared/` | 服务端验证、HMAC 与限流配置判断；验证器亦用于前端 |
| `supabase/functions/.env.example` | 仅服务端配置模板，无真实值 |
| `supabase/config.toml`, `supabase/functions/deno.json` | Edge 网关和依赖配置 |
| `infrastructure/` | Cloudflare Worker 签名代理和默认关闭配置 |
| `src/services/data.js`, `records.js` | Live/Demo 读取、字段适配、状态计算、真实提交 |
| `src/submission.js`, `verification.js`, `corrections.js` | 预览、验证挑战、待审核提交、纠错表单 |
| `src/main.js`, `filters.js`, `sidebar.js`, `styles/main.css` | 模式提示、加载/错误/空状态、检索和安全呈现 |
| `vite.config.js`, `.env.example`, `.gitignore` | base 路径、密钥类型检查、模板和忽略规则 |
| `supabase/admin/review.sql` | 管理员查看、修正、批准、拒绝和纠错操作模板 |
| `supabase/tests/permissions.sql` | Dashboard 可执行的只读权限审计 |
| `tests/*.test.js`, `tests/browser/`, `scripts/` | 隔离的数据库、接口和浏览器测试；测试数据与清理 |

新增文件主要为 SQL 迁移、`supabase/admin/`、`supabase/tests/`、`supabase/functions/`（含 Deno 配置、锁文件和运行时测试）、`infrastructure/`、`src/services/records.js`、`src/corrections.js`、`src/verification.js`、三个 `scripts/` 工具、验证/接口/数据库和 Live 浏览器测试，以及本操作手册。修改了 `.env.local`（仅本机）、根 `.env.example`、`package.json`/`package-lock.json`、Vite/Playwright 配置、原有 main/filter/sidebar/submission、样式、浏览器回归、README 和三份编辑政策/方法/字段文档。原有 `src/map.js` 和演示数据没有改动。

Vite 在启动和构建时读取 `.env.local`；修改环境变量后必须重启开发服务器，生产构建必须重新执行。环境变量模板：

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_DATA_MODE=demo
VITE_PUBLIC_SUBMISSIONS_ENABLED=false
VITE_TURNSTILE_SITE_KEY=
VITE_SUBMISSION_ENDPOINT=
```

只有 `sb_publishable_` 前缀的 Publishable Key 可放入前端；发现其他类型时 Vite 会停止启动或构建，且不会输出其值。浏览器可见的 Publishable Key 不代替数据库权限。`.env.local` 和 Edge 的 `.env.local` 都被 Git 忽略。数据库密码、Secret Key、Service Role Key 不得出现在任何 `VITE_*` 变量中。

设置 `VITE_DATA_MODE=live` 后只读真实数据库，不会回退到 demo；缺少表、连接失败或超时会显示明确错误。空数据库会显示空结果。读取按 500 条分页，不会只显示第一批。线上活动始终无地图坐标。仅当明确启用前端标志、配置 site key 和入口地址时才提供发送按钮；这些前端条件不是安全边界，服务器仍会独立拒绝未配置的请求。

## 2. 数据库结构和权限

四张业务表均启用 RLS：

- `incidents`：英文/中文标题、描述，日期、地域、精度、类别、bias/legal 独立状态、来源、核实时间、发布状态及时间戳。发布要求来源和核实时间，不能自动将伤害归为司法认定的仇恨犯罪。
- `events`：活动字段、带时区时间戳与 IANA 时区、公开地点、可空坐标、官方链接、关联事件外键、活动状态、发布状态、数据来源、核实时间和时间戳。
- `event_submissions`：待审活动字段和隐私声明；`submission_id`、审核字段、唯一的正式活动关联、去重摘要。默认 pending。审批函数以行锁和事务保证一致性。
- `correction_reports`：记录 ID/类型、问题类型、说明、来源、提交时间、处理状态及去重摘要。不收集举报人联系方式。

内部 `ava_private.rate_limits` 和 `used_tokens` 同样启用 RLS；仅限受控函数使用。

| 调用方 | 已发布正式记录 | 待审核/纠错记录 | 修改、删除、批准 |
| --- | --- | --- | --- |
| anon / authenticated | 仅 SELECT；draft、archived、test 均不可见 | 无读取或 INSERT 权限 | 全部禁止 |
| Edge 服务端 service_role | 只读正式记录以校验关联 | 显式授予 INSERT/SELECT | 不授予正式表写入或审批函数执行权 |
| SQL Editor postgres | 管理员权限 | 可查看和修正 | 可调用事务审核函数 |

迁移在同一个事务内显式 REVOKE/GRANT 和建立策略，不依赖 Supabase 默认授权。管理函数为 SECURITY INVOKER、固定空 search_path；仅 postgres 可执行。限流函数为 SECURITY DEFINER、固定空 search_path；仅 service_role 可执行。没有匿名数据库 INSERT 策略。

## 3. Supabase Dashboard 的具体步骤（由你执行）

1. 建议先使用独立测试项目；确认没有同名业务表。迁移是一次性脚本，遇到冲突会整体回滚，不会覆盖已有表。不要重复执行。
2. 打开对应项目 → **SQL Editor → New query**，以 **postgres** 角色运行 `supabase/migrations/202612090001_community.sql` 的全部内容（含 begin/commit）。此脚本不会插入演示数据。
3. 另开查询，执行 `supabase/tests/permissions.sql`。RLS 和权限布尔结果应为 true；空表的 bool_and 为 NULL 是正常情况。确认只有两个公开 SELECT 策略，没有 intake 的匿名写入策略。
4. 在 Table Editor 检查四张业务表。保持待审表和纠错表不可公开读取。不要为了让前端“能用”而添加 anon INSERT/UPDATE 策略。
5. 若要添加真实的历史记录或手工活动，由管理员核实内容、官方来源、公共地点和法律表述，再设置 published 与 last_verified。不要导入 `public/data/` 或 TEST 夹具。
6. 设置本机 `VITE_DATA_MODE=live` 并重启 Vite。公众提交仍保持关闭。没有真实记录时看到空列表是预期行为。
7. 可运行 `npm run test:remote-read`：只发出 GET/SELECT 读取请求，使用与前端相同的 public schema、完整字段和发布筛选，不写入任何记录，不输出密钥。它报告 HTTP 状态和错误代码，验证已发布表的读取通路与待审表访问拒绝；不能代替完整 RLS 内容测试。项目 URL 应使用根地址，不带 `/rest/v1/`；SDK 会自行追加该路径。

## 4. Edge Function 和 Worker 部署步骤（本次不执行）

需要先安装 Supabase CLI，并在独立开发/测试项目演练。

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

把 `supabase/functions/.env.example` 复制为同目录的 `.env.local`，在本地编辑器填写，避免把秘密写入命令历史。`SUPABASE_URL` 由 Supabase Edge 运行环境提供，本地 serve 时由 CLI 提供。`AVA_SERVER_KEY` 只在服务端 secret store 中设置为该项目 Secret Key 或旧 service-role 凭据；它用于受控接收，不可复制到前端。新旧密钥的区别参见 [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)。

首先使用关闭状态：

```dotenv
SUBMISSION_MODE=disabled
PUBLIC_SUBMISSIONS_ENABLED=false
```

在你决定部署测试接口时：

```sh
supabase secrets set --env-file supabase/functions/.env.local
supabase functions deploy community-submit
```

`verify_jwt=false` 是匿名无注册入口的配置，安全控制在 handler 内完成，绝不表示允许无验证写入；参见 [Supabase Edge Function authentication](https://supabase.com/docs/guides/functions/auth)。此状态下接口返回 503。

受保护开发测试使用 `SUBMISSION_MODE=protected_test`，随机的 `DEV_SUBMISSION_TOKEN` 和 `RATE_LIMIT_HASH_SECRET` 均至少 32 字符。仅 CLI/开发脚本以 `x-ava-dev-token` 请求，不可放入前端。此模式写入 source_type=test，不能批准为公开活动，不会出现在公开读取中。仍需通过服务器验证和数据库限流。

正式安全入口设计是：**浏览器 → Cloudflare Worker → HMAC 签名的 Edge Function → 验证/限流 → 私有 pending 表**。避免信任任何可伪造的客户端 X-Forwarded-For；Worker 使用 Cloudflare 注入的网络 IP，按请求时间、IP 和原始 body 签名；Edge 验证签名和 60 秒窗口。IP 不入业务表，限流只保留 HMAC 摘要；不记录请求 body、参与者或 token。

上线前需要完成以下全部配置与远程验收，当前不要开启：

1. 在 Turnstile 配置允许的站点域名，获取 site key（前端）和 secret key（仅 Edge）。服务器向 Siteverify 验证 success、精确 hostname 和 action（ava_event / ava_correction）；不信任前端结果。令牌一次性及过期规则见 [Cloudflare 服务端验证文档](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)。
2. 在 `infrastructure/wrangler.toml` 设置确切的 ALLOWED_ORIGINS（只有协议、主机、端口，不含仓库路径）、Edge URL、浏览器安全 Publishable Key。用 `npx wrangler secret put GATEWAY_HMAC_SECRET --config infrastructure/wrangler.toml` 保存随机共享秘密；相同值只保存在 Edge secret store。
3. Edge 设置 TURNSTILE_SECRET_KEY、TURNSTILE_HOSTNAMES、ALLOWED_ORIGINS、GATEWAY_HMAC_SECRET、RATE_LIMIT_HASH_SECRET。后两个至少 32 字符。建议生产不配置 DEV_SUBMISSION_TOKEN。
4. 数据库限流为每路由每 IP 摘要每小时 5 次，全局每小时 100 次，原子计数并拦截 CAPTCHA 重放。计数失败会拒绝写入。按请求清理超过两小时的计数、超过有效期的令牌；若需严格的无流量到期清理，请另行配置受控定时清理。配置 Cloudflare 网关/WAF 请求速率限制作为额外入口保护，避免异常流量占用全局配额。
5. 验证直连 Edge、签名伪造、CAPTCHA 缺失/重放/hostname 或 action 不符、限流数据库不可用都不能写入。测试并验证隐私声明和人工审核要求。
6. 只有验收完成且你决定开放后，才将 Worker 的 PUBLIC_SUBMISSIONS_ENABLED、Edge 的 PUBLIC_SUBMISSIONS_ENABLED、前端 VITE_PUBLIC_SUBMISSIONS_ENABLED 设为 true，并将 Edge SUBMISSION_MODE 设为 public。前端 VITE_SUBMISSION_ENDPOINT 必须指向 Worker，而非直连 Edge。Worker 的部署命令是 `npx wrangler deploy --config infrastructure/wrangler.toml`。这些是后续操作说明，本次没有执行。

缺少任意服务端配置时接口默认关闭。公共提交有 24 KB 总请求体限制、字段白名单、文本长度、URL 协议、经纬度成对和范围、IANA 时区及 DST 时间校验、结束时间校验、公开声明验证。所有管理员字段都拒绝接收。接口不抓取用户 URL，避免 SSRF；链接内容的真实性及地址是否属于住宅仍由管理员核查，不能靠文本验证可靠判定。完全相同的标准化提交由数据库唯一摘要拒绝重复；有语义差异的近似重复仍由人工审核。

## 5. 管理员审核一条活动

打开 `supabase/admin/review.sql`。先执行待审查询，选择 submission_id。检查官方公告、是否向公众开放、地点和隐私、时区、取消情况以及关联事件。必要时通过 Table Editor 或带 `moderation_status='pending'` 条件的 UPDATE 修正活动内容；不要手工设置审核字段或直接复制 INSERT。

复制真实 UUID 后，在 SQL Editor 以 postgres 执行：

```sql
select public.review_event_submission(
 '替换为真实的submission UUID'::uuid,
 'approve',
 '已核实官方公开公告、公共场地、时间和隐私，无参与者个人信息。'
);
```

函数在同一事务里锁定提交、创建已发布 event、写入正式活动关联、更新 approved、reviewed_at 和审核备注。重复 approve 返回同一个正式活动 ID；中途任一更新失败全部回滚。rejected 不可再次批准；如需重新提交应由申请人提交修订内容。source_type=test 的记录直接拒绝公开批准；标题中出现 TEST 的其他提交也应由管理员拒绝，不得冒充真实活动。

拒绝使用相同函数，将 decision 改为 `reject` 并写明原因，不会创建正式活动。取消活动更新 events.event_status 为 cancelled，保留记录用于历史检索。纠错表通过管理员读取并处理，修正正式记录后更新 report 状态和处理备注，不向公众暴露待处理报告。

## 6. 用户 A → 审核 → 用户 B 验证

当前本地验证分两部分：嵌入式 PostgreSQL 实际执行权限和审批事务；Chrome/Edge 通过隔离的模拟网络验证界面与共享记录行为。它们不是“已连接远程 Supabase”的证明。

未来端到端验收在安全配置完成后进行：

1. 独立测试项目先验证 SQL 和接口安全。虚构 TEST 只允许存在于隔离数据库；不要把 demo 或 TEST 放进真实公开项目。
2. 对真实公共系统验收，A 必须提交一条真正已公开宣布且可核实的活动（不要为了测试编造活动）。填写表单 → 预览 → Turnstile → Send for review，记录真实返回 UUID。提交失败或无法确认时不得看到成功提示。
3. B 用 Edge 或另一浏览器打开 Live 页面，应看不到待审活动。匿名访问 intake 表和直接正式表写入应被拒绝。
4. 管理员按上节流程批准，检查 published_event_id 与审批状态，并重复批准确认没有新 event。
5. B 刷新页面，搜索活动名称/城市/类型/形式，应读取到同一正式记录；A 刷新亦可读取。线上活动无地图标记，线下公开地点保持地图联动。
6. 测试取消、结束时间、纠错处理，以及错误 URL、重复提交、接口失败和重放拒绝。记录真实执行证据后才能判断远程验收通过。

如果当前没有适合的真实活动，不要在公开数据库制造一条测试活动。使用本地自动化或独立测试数据库完成验收，不以虚构数据冒充正式公开记录。

## 7. 测试、数据脚本与清理

```sh
npm test
npm run test:security
npm run test:fixtures
npm run test:browser
npm run build
```

本机 Deno 检查与运行时测试可以重跑（首次需要下载 CLI/依赖，之后可使用缓存；不访问真实数据库）：

```sh
npm exec --yes --package=deno -- deno check --config supabase/functions/deno.json supabase/functions/community-submit/index.ts
npm exec --yes --package=deno -- deno test --config supabase/functions/deno.json supabase/functions/tests/runtime_test.ts
```

`test:fixtures` 是独立数据脚本，创建一次性内存 PostgreSQL、插入一条明确 TEST 的 pending 活动，最后 close 丢弃数据库；无远程 URL 或密钥，无持久化清理风险。数据库自动化同样在一次性数据库运行。Chrome/Edge 测试自动启动 5174/5175 两个使用虚构 URL/key 的 Vite 进程并拦截所有数据库请求；不使用 `.env.local` 真实连接，不写远程。截图在被忽略的 `test-results/`。

若你以后在保护测试接口手工创建了 source_type=test 的记录，管理员可执行以下仅删除 TEST intake 的清理（先检查数量）：

```sql
select count(*) from public.event_submissions where source_type='test';
select count(*) from public.correction_reports where source_type='test';
begin;
delete from public.event_submissions where source_type='test' and published_event_id is null;
delete from public.correction_reports where source_type='test';
commit;
```

不可用广泛的 TRUNCATE 或标题匹配删除业务记录。

## 8. 验收范围与限制

本机执行覆盖：迁移可执行性、所有表 RLS、anon/authenticated 只读已发布记录、待审/纠错拒读、正式表禁止写改删、禁止普通角色和 Edge 批准、字段注入拒绝、无效 URL/超长/坐标/时间/DST 拒绝、重复批准幂等、中途失败回滚、限流/令牌防重放、CAPTCHA hostname/action 分支、写入失败不返回成功、Live 错误不回退、空状态、Chrome/Edge 读取一致的界面模拟、地图及移动端回归、构建。另使用临时 Deno CLI 执行 Edge 入口类型检查和 Deno 本地运行时冒烟测试。

本地结果：`npm test` 14 项通过；浏览器完整回归 6 项通过；Deno 运行时 2 项通过，入口类型检查通过；Demo 构建和使用假连接信息的 Live 完整功能构建均通过。默认 Demo 主包约 294 KB gzip，包含时间转换与真实提交逻辑的 Live 主包约 405 KB gzip；体积提示不阻断构建。

未执行：远程迁移、远程 PostgREST 权限实测、真实 Cloudflare Siteverify/WAF/Worker、已部署 Edge 的平台运行环境和网关集成、真实匿名 A→管理员→B 全链路、原生数据库多连接同时批准的竞争测试。测试使用 PGlite PostgreSQL，不等于目标 Supabase 平台的完整集成环境。本机无 Supabase/Docker CLI；不假称通过平台部署测试。

已知限制：核心双语保留，完整表单/政策翻译仍待完成；无结束时间的活动在开始后归为 Past（详情明确说明未提供结束时间），避免永久 Ongoing；状态每分钟重算，跨浏览器已批准数据需刷新获取；基于标题/链接/时间的近似重复、真实住宅识别与链接真实性必须人工核查；MapLibre 主包仍有非阻断体积提示。尚未实现独立管理员前端、通知、提交者追踪或审核结果公开查询，本阶段不需要收集个人联系方式。

下一阶段先完成独立测试项目中的平台集成与滥用测试，再补充管理员审计身份、持续监控、严格定时清理、完整翻译、加载性能和适当的自动刷新。不要在验证前开放公开提交。
