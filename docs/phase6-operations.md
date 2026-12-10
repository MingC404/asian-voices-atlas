# Phase 6 集中操作与真实验收

本轮只完成本地代码、公开来源研究和只读检查。未执行远程 SQL、未写测试数据、未创建账号、未 push、未部署更新、未开放公众提交。本文取代 Phase 5 的第二测试项目方案；只复用现有 Supabase、Worker、Widget 和后台。

## 数据与来源

核查日期：2026-12-09。52 条海报候选保留在 `data/staging/phase6_actions_poster.csv`，逐条来源、海报指针、变更和暂缓理由保留在 `data/staging/phase6_actions_candidates.json`。实际可发布 23 条，暂缓 29 条；19 条有来源坐标，1 条线上，1 条加拿大。另有 3 条既有 Action，不覆盖管理员修改。未匹配坐标的线下活动仍可通过列表发现。

- 跟踪页：https://houniaohome.com/tracker/jacky-liang/
- 原始联合公告：https://www.ucausa.org/national-rally
- Irvine 原始公告：https://luma.com/vosfhzft （结束时间更新为 13:00）
- Richmond 原始公告：https://www.eventbrite.com/e/justice-for-jacky-liang-a-community-candlelight-vigil-tickets-2006245245536
- San Jose 存在 12:00 与 15:00 冲突；Doraville 地点更新、Princeton/Iowa City 时间不明、法院日程和私人/未确认场所等均暂缓。不得为了达到海报数量而发布。

加拿大日期使用 IANA tzdata 2026.6：BC 在 2026 年改为全年 UTC−07，不能用旧浏览器 ICU 将 Richmond 的 15:00 转为 23:00Z；应为 22:00Z。共享时区表覆盖 2020–2040 年，范围以外回退运行时 Temporal/Intl；未来法律变更需要更新表。官方依据：https://news.gov.bc.ca/releases/2026AG0013-000209 。

Memory：核对 16 条，4 条事实更新（包含 Phase 5 的 3 条），2 条坐标升级。Liang 使用 West End D 线 Fort Hamilton Pkwy，站号 60 / GTFS B13，40.640914, −73.994304；明确排除同名 N、F/G 站。这是公共车站参考点，不是受害者精确位置。Manzanar 使用 NPS 公共历史遗址参考点。其余保留较粗精度，不公开私人住所。详见 `data/curated/phase6_memory_quality.json`。

来源：MTA https://data.ny.gov/d/39hk-dx4f 、州参议员声明 https://www.nysenate.gov/newsroom/press-releases/2026/stephen-t-chan/statement-office-state-senator-stephen-t-chan-fort 、NPS https://npgallery.nps.gov/AssetDetail/48cdd6e8-319a-437e-b26b-6713941d9bfd 。

重新生成本地批次（不连接数据库）：

```powershell
uv run --no-project --python 3.14 --with tzdata python scripts/data/phase6_actions.py
uv run --no-project --python 3.14 --with tzdata python scripts/data/phase6_memory.py
```

只有需要重新查询公共地址时才给第一个命令加 `--geocode`。Census 地址插值标为 street，不宣称是实测入口。延期导入前必须重查即将发生的活动；Liang 批次到 12/14 会拒绝过期证据。

## 授权后的数据库操作

已执行 001–003，不要重复执行。推荐在授权后只执行 **`supabase/release/phase6_release.sql`** 一份集中脚本：Supabase Dashboard → 项目 → SQL Editor → New query → 完整粘贴并 Run。它包含以下五份文件，整个发布在一个事务中；Memory 基线冲突会回滚整批。成功后不要再重复运行结构迁移。脚本尚未在远程执行，已在本地 PostgreSQL 验证。

以下为集中脚本的组成与顺序，**不要与集中脚本重复执行**。如果用户已单独执行部分迁移，先核对进度，再只执行剩余文件。

1. `supabase/migrations/202612090004_memory_import.sql`
2. `supabase/migrations/202612090005_phase6.sql`
3. `data/curated/phase6_memory_updates.sql`（整合 Phase 5 更新，不再单独执行旧 Memory 批次）
4. `data/curated/phase5_action_reference.sql`（Cadman Plaza）
5. `data/curated/phase6_actions_publish.sql`

Memory 导入有基线和并发编辑检查：出现 conflict 时停下核对，不能强行覆盖。Action 批次按稳定 ID 和官方链接+开始时刻防重复，重复执行不改已有记录。预计正式库仍为 16 Memory、Action 从 3 增至 26；真实验收若先批准同一真实活动，则批次跳过该活动，最终数量不重复增加。

重新组装集中脚本：`node scripts/data/build-phase6-release.mjs`。命令只生成文件，不连接数据库；数据变化后先重新核查，再生成并审阅。逐条来源审查见 [记录清单](phase6-data-review.md)。

005 只在私有 `event_submissions` 增加两个可选联系字段，限制长度和格式。公开 events 不含联系列。Owner/Moderator 可通过受限 RPC 查看、修改；匿名和 Data Editor 不能读取待审队列。审批明确列出公开字段，不复制联系信息；若公开文本包含同一联系值则拒绝审批。审核日志的前后快照删除联系列。审核员仍须检查人工填写的说明/来源是否夹带私人信息，不要把联系信息写入审核备注。

## 授权后的后端部署

先完成 005，再部署函数。现有 Secret 不需要读取或重新粘贴，绝不能放入 VITE_*。

```powershell
npx supabase functions deploy community-submit --project-ref idrqevamoprynqzjazpj
npx wrangler deploy --config infrastructure/wrangler.toml
```

Site Key 位于 `.env.local` 的 `VITE_TURNSTILE_SITE_KEY`；Turnstile Secret 只在 Supabase Edge Secrets。`GATEWAY_HMAC_SECRET` 在 Worker Secrets 与 Edge Secrets 中完全一致。部署时保持 Worker `PUBLIC_SUBMISSIONS_ENABLED=false`、Edge 提交模式关闭、前端 false。检查两个 HTTPS 地址均拒绝公开提交，然后再进入受保护验收。

## 最小真实验收（需要一次性授权）

不新增 Supabase 项目，不将 TEST 活动公开发布。

1. 先使用现有 `protected_test`：临时配置服务端 `DEV_SUBMISSION_TOKEN`，提交明确 TEST 的在线记录，记录返回 ID；验证 pending、匿名不可读、管理员修改/Hold/Reject、TEST 无法批准。不要用 protected_test 的成功声称 Turnstile 已通过。
2. 在同一个 Worker 设置 `TEST_ACCESS_REQUIRED=true`，通过秘密存储设置至少 32 字符的 `TEST_ACCESS_SECRET`。前端生产变量继续 false。先验证无凭证/错误凭证拒绝，再临时启用 Worker 和 Edge public 路径；只有测试驱动对这个 Worker 请求注入 `x-ava-test-access`。凭证不放网页构建、VITE_*、URL 或日志，不向其他域发送。不要仅靠 Origin/CORS 当访问控制。
3. 复用真实 Widget。用户可能需要在 Cloudflare 控制台允许测试 hostname（localhost 或已控制的正式 hostname），并在可见 Chrome 中完成挑战。Edge 的 hostname allowlist/action 必须与 Widget 相符。使用真实 Siteverify，不能以 dummy token 验收。
4. 经授权选择 **一条已独立核实的真实活动**（建议 Irvine 原始公告），提交后管理员核实并批准；用户 B 的独立 Chrome/Edge 匿名会话能检索；公共响应、Popup、分享和日志没有私有联系信息。不要发布虚构 TEST。若不授权这条真实写入，则真实发布链路明确记为未执行。
5. 两个已授权审核会话对同一待审记录并发批准，返回同一 event ID，events 只增加一行。可复用 Owner 与现有 Moderator；若没有第二位，仅在授权范围内创建一个临时 Moderator，完成后撤销角色/会话并删除账号。禁止用 SQL 模拟 auth.uid() 冒充真实 Auth 验收。
6. 分别验证无效 token、过期/replay、hostname/action 错误、伪造/缺失 HMAC、非法字段、重复内容、频率限制。每项使用能到达目标验证层的请求；关闭状态的 503 不能证明后续验证通过。每来源/类型小时额度及全局额度以现有代码为准，测试少量请求，记录消费的窗口。
7. 回滚顺序：先 Edge 关闭，再 Worker 关闭，前端始终 false；精确清理记录的 TEST submission/report ID（不要全表删除），保留必要审核日志；删除临时凭证和账号。真实已核实并批准的活动保留，与批次去重。

精确开关：受保护测试时 Edge `SUBMISSION_MODE=protected_test`，Worker 和前端仍关闭；全链路私有验收时 Edge `SUBMISSION_MODE=public`、`PUBLIC_SUBMISSIONS_ENABLED=true`，Worker `PUBLIC_SUBMISSIONS_ENABLED=true`、`TEST_ACCESS_REQUIRED=true`，并设置 `TEST_ACCESS_SECRET`。仅受控测试驱动连接该入口，正式前端继续 false。结束时恢复 Edge `SUBMISSION_MODE=disabled`、`PUBLIC_SUBMISSIONS_ENABLED=false`，恢复 Worker false；确认两端 503 后删除临时 token。不得把测试凭证提交 Git。

用户需要集中授权：004/005、上述数据批次、后端更新部署、临时服务端开关及测试凭证、限定 TEST 写入/精确清理、一条真实活动的人工审核发布、必要的一个临时 Moderator。账号浏览器登录和可见 CAPTCHA 由用户完成；其余可由 CLI 完成。无需把 Secret、密码或 JWT 发到聊天。

## GitHub Pages 最少操作

真实验收完成后再获得最终 push/发布授权。仓库路径 `E:/MUSA/asian-voices-atlas`，目标 `MingC404/asian-voices-atlas`。工作流 `.github/workflows/pages.yml` 为手动触发，Vite base `/asian-voices-atlas/`，同时构建 `index.html` 与 `admin.html`。

用户在 GitHub Settings → Pages 选择 GitHub Actions；在 Settings → Secrets and variables → Actions → Variables 设置 Project URL、Publishable Key、Site Key、Worker HTTPS endpoint（均为浏览器可用配置）。CLI 在授权后可以配置这些变量、commit/push 和触发工作流。页面首次可保持提交关闭上线。真正开放提交须云端关键安全验收通过并明确授权后，调整 Edge、Worker、前端构建三处；当前工作流仍强制 false。

尚未完成的真实验收：新版 005 在托管 Supabase 的实际行为、真实 Siteverify/hostname/action、受保护 Worker 转发、真实 pending 写入及人工发布、双账号并发、云端限流和故障恢复、最终 Pages 跨浏览器访问。不能用本地 PGlite/浏览器 mock 替代这些结果。
