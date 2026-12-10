# 最小隔离验收与待授权操作

> 已被 Phase 6 方案取代：见 [当前集中操作与验收](phase6-operations.md)。不再创建第二个 Supabase 项目或测试 Widget。以下仅保留历史记录，不应照此创建资源。

目标：真实 Turnstile → 带访问凭证的测试 Worker → HMAC → 原有 Edge → 测试数据库 → 原有审核后台。生产开关始终关闭。不使用 protected_test 代替完整链路。

## 最小新增资源

1. 一个临时 Supabase 测试项目（或已有可用的隔离项目）。复用 001–003 migration、同一 Edge、同一后台，不复制设计或开发另一套系统。必须隔离正式 events，才能安全发布 TEST 活动并验证匿名读取。
2. 一个临时 Worker `ava-intake-acceptance`，复用现有 Worker 源码；仅套 `acceptance-worker.js` 的访问凭证检查。缺少 `TEST_ACCESS_SECRET` 或凭证错误均不能提交，因此不依赖 CORS、隐藏 URL 或创建额外 Cloudflare Access 站点。本轮配置默认为 false，未部署。
3. 一个测试 Turnstile Widget，允许 `127.0.0.1` / `localhost`。使用真实测试 Widget 的真实 Secret 与 Siteverify，不使用官方永远通过的 dummy key 来声称真实验证成功。

测试访问密钥只由 CLI 测试驱动持有，通过 `x-ava-test-access` 发给这一测试 Worker；不放 VITE_*、网页 JS 或对第三方的全局请求头。真实页面测试可由 Playwright 仅拦截此 Worker 的请求注入头，用户必要时手动完成可见的 Turnstile challenge。生产 entry/config 不引用 acceptance entry。

## 用户只需集中完成／批准的操作

- 创建或指定临时 Supabase 项目，给出非秘密 Project Ref，并确认允许在该项目运行 001–003、部署函数及写入 TEST 数据。
- 创建测试 Widget；Site Key 可提供给开发工具，Secret Key 由用户直接填测试项目 Edge Secrets。
- 测试项目 `AVA_SERVER_KEY` 由用户直接填 Edge Secrets，不发到聊天。
- 确认允许在测试项目创建一个临时 Owner、两个临时审核员及一个普通测试账号；创建后授权登录资料只进入受保护的测试环境，日志不输出密码/JWT。测试 Owner 登录可由用户在可见浏览器中完成。生产 Owner 的账号或密码不会复制到测试项目。
- 授权测试 Worker 的部署、仅测试项目的开关调整、测试写入和清理。以上均不包含生产开关调整。

其余可由 CLI 批量完成：非秘密配置、测试 migration、Edge/Worker 部署、独立测试 HMAC/访问密钥/限流摘要密钥的生成及秘密存储（不打印、不覆盖生产密钥）、启动 5210 测试页面、执行测试并汇总结果。八项 Edge 配置在测试项目单独设置，不修改生产项目的全局 Secrets。

## 验收顺序与预期

1. 无访问凭证直接调用测试 Worker 必须 403；未配置测试密钥必须 503。
2. 浏览器完成真实 Turnstile 后，通过访问门禁和真实 Worker HMAC 的有效 TEST 活动得到 201 + pending ID。
3. 匿名查询正式表中看不到 pending；私有表读取仍被拒绝。
4. 管理员在原后台修改、Hold、Reject、Approve。另一个浏览器匿名查询可看到已批准的 TEST 数据，仅限测试项目。
5. 两个不同审核员账号同时批准同一提交，得到相同正式活动 ID，events 只增加一行；审核日志保持完整。普通账号、Data Editor、被撤权的旧会话无法审核或提权。
6. 原始请求直连 Edge、缺失/篡改/过期签名均拒绝；正确签名但缺失、失效、hostname/action 不符的验证码均拒绝。重复 token 通常由数据库预先返回429；新 token 重复相同业务内容返回409。
7. 使用不同业务内容及新的真实 token 验证每来源/类型每小时5次、全局100次的限流。不要消耗生产配额；暂存环境按已记录测试身份精确清理，或等窗口结束。
8. 非法URL、超长字段、非法坐标/时间、管理员字段注入、超过24KB请求体必须被拒绝。错误条件组合可能先触发前置门禁，不能仅凭一个403就宣称所有后续验证通过。
9. 在隔离部署故意使用无效测试依赖验证失败关闭：数据库不可用、Siteverify 不可用、限流不可用均不得返回成功；不修改生产密钥。
10. 检查 Network、构建产物和日志没有后端密钥。保存只有测试 ID、状态码和断言的报告；清理全部测试记录、测试 Auth 账号及暂时角色；销毁临时资源。

当前：生产 Worker/Edge 关闭状态已通过，后端 SDK 私有表只读检查通过；上述涉及真实 Turnstile、审核和并发写入的测试尚未执行。隔离配置与门禁本地代码已准备，并不代表已创建测试资源或获得远程写入授权。
