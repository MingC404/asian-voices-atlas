# Phase 6 云端验收续接

核查日期：2026-12-10（America/New_York）。本文记录生产 SQL 已执行后的验收；早期 delivery / operations 中的“尚未执行”和 16/26 预期为历史状态，不应据此重跑 SQL。

- 用户确认生产 SQL 已完成。本轮没有执行 SQL；匿名只读查询复核为 16 条 published、非 TEST Memory，103 条 published、非 TEST Action。
- 用户已在普通 Chrome 登录 Owner；本机 Turnstile 页面真实挑战已通过。该检查页不保存 token、不提交数据，因此不能算服务端 Siteverify 成功。
- 上轮 `phase6_cloud_protected.json` 记录了私有 TEST pending 写入、去重、限流、匿名私有读取和匿名写入/审批拒绝。唯一记录的 TEST ID 为 `98b72176-ad23-4fdb-a830-8bb84ec614ef`；它不得发布。
- 上轮 `phase6_cloud_gateway.json` 记录了访问门禁、HMAC 和无效 CAPTCHA 拒绝。无效 token 被拒绝不能代替有效 token 的全链路成功。

## 本机手动控制台

启动：`node scripts/manual-cloud-acceptance.mjs`，仅监听 `http://127.0.0.1:5186/`。不打开自动化 Chrome，不执行 SQL，不读取 service key。检查已覆盖 UTF-8、浏览器脚本语法、无/伪造本机会话拒绝和错误 Host 拒绝。

控制台与普通后台的内存会话独立，需要 Owner 在控制台登录一次。密码由浏览器直接发送 Supabase Auth；JWT 和 Turnstile token 仅在进程内存使用，不写入验收文件。Worker 访问凭证仅在 Node 服务端读取和使用，不发送网页。

控制台先验证既有 TEST 的编辑、私有联系字段、Hold、TEST 批准拒绝和 Reject。随后等待一次新的真实 Turnstile 挑战，使用已核实的 Irvine 活动提交：2026-12-12 10:30–13:00 America/Los_Angeles，来源 https://luma.com/vosfhzft 。审批须复用 `b7cb1142-f209-5420-8fb4-53d22f092cfb`，保持公开 Action 为 103，不重复插入公开活动。

提交窗口内临时启用 Edge public 验证路径，并允许真实本机 Widget 的 `127.0.0.1` hostname；Worker 必须先证明无凭证/错误凭证均拒绝。Edge 在提交的 finally 路径关闭，之后才进入审批。控制台检查旧版本审批拒绝、Hold、同一 Owner 的并发重复审批、匿名公开读取和审计联系方式脱敏。

运行证据写入 `data/staging/phase6_cloud_manual.json`；阶段与已确认 submission ID 写入 `.manual-acceptance-state.local`。启动控制台或生成网页不代表这些云端检查通过，必须以运行证据为准。中途失败应先核查并关闭 Edge，按已记录 ID 续接，避免重复提交。

## 本轮实际结果

控制台真实运行完成，证据见 `data/staging/phase6_cloud_manual.json`。所有已执行断言通过：

- 真实 Owner 身份已通过 RPC 复核；既有 TEST 编辑、私有联系字段、Hold、TEST 批准拒绝、Reject 均通过，记录以 rejected 保留，不公开。
- 真实 Turnstile → 受保护 Worker → HMAC → Edge → 私有 pending 返回 201。新 submission ID：`102d192a-3c99-495b-be47-1843ab311abd`。同 token 重放返回 429；启用期间直连 Edge 无 HMAC 返回 403。
- Edge 在请求结束后已恢复 disabled / false，随后执行 Owner 审批。旧 updated_at 审批返回 PostgreSQL `40001`（HTTP 500），未发生错误批准；Hold 成功。
- 同一 Owner 两个并发 approve 均返回既有 event ID `b7cb1142-f209-5420-8fb4-53d22f092cfb`。submission 最终 approved，公开数据独立匿名复核仍为 16 Memory / 103 Action。
- 公开完整行响应不含私有联系方式或联系字段；相关真实审计记录存在且已脱敏。
- Worker 已按 `infrastructure/wrangler.toml` 恢复 PUBLIC_SUBMISSIONS_ENABLED=false，关闭部署版本 `a6c9e7ee-14dd-46a1-b812-147735c137f3`。Worker、Edge HTTPS 入口均复核为 503，前端开关仍 false。
- Supabase DEV_SUBMISSION_TOKEN 已删除，并以密钥名称列表确认缺席；Worker TEST_ACCESS_SECRET 已删除并复核缺席。本机旧凭证文件已删除，Owner 控制台已停止，进程内存会话随之释放。
- Supabase 清理命令虽报告成功，但随后 CLI 异常退出；通过单独查询确认删除成功。旧脚本使用的 Wrangler `--force` 参数不受当前 CLI 支持，已改为交互确认输入，实际删除完成。

本机 Widget 及 Edge hostname 白名单仍允许用户添加的 `127.0.0.1`，生产 hostname `mingc404.github.io` 保留；不影响两个关闭入口。未来重新验收需重新准备测试凭证，不能直接重跑已完成的提交。

## 尚未完成的边界

- 同一 Owner 的两个并发请求不等于两个独立账号；双账号并发仍未执行。
- Node 匿名独立请求不等于两个真实浏览器会话；正式 Pages 跨浏览器显示仍需另验。
- TEST 采用拒绝保留以保留审核证据；本轮不通过 SQL 删除私有记录。
- 本轮未 push 或发布正式 Pages，未开放公众提交。正式发布和公众开放仍需后续处理。
