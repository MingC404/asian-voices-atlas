# Phase 6 发布与公众提交

正式网址：https://mingc404.github.io/asian-voices-atlas/ 。审核后台：同一路径下的 `admin.html`。

生产 SQL 已执行，公开基线为 16 Memory / 103 Action，均排除 TEST。不得重跑 SQL、恢复旧 16/26 预期、重复处理既有 Irvine 审批或重建本机测试凭证。

## 最终交付状态（2026-12-10）

- GitHub Pages 已部署成功，应用提交为 `c424ab003a1a3c39cb40c0d7f4cfd5cbe27fb431`：[部署运行](https://github.com/MingC404/asian-voices-atlas/actions/runs/48479123775)。后续仅更新本文档，无需重新构建应用。
- 正式 Chrome、Edge 两个独立浏览器会话实际通过：首页 HTTP 200、16/103 计数、Vincent Chin 与 Irvine 详情、地图点位及列表入口、无坐标线上活动、中英文、移动 Bottom Sheet、无复制链接控件、Submit Event 及真实 Widget 加载。
- 用户在正式站完成真实挑战与发送，返回成功编号；随后用户确认在正式 Owner 后台完成对应 pending 收件核对及 Reject。内容为用户随填测试，保持 rejected 并保留审核证据，不作为真实活动发布。具体编号仅保存在忽略的本机交付记录中，不提交私有内容。
- Owner 私有状态由用户在正式后台确认；本轮收尾没有用服务端密钥模拟 Owner，也没有直接读取其浏览器会话或声称另做了 authenticated RPC 复核。
- 拒绝测试投稿后，独立匿名只读复核仍为 16 已发布 Memory、103 已发布 Action；待审提交和纠错表继续返回 401 / 42501。
- 最终公众提交保持开放：前端 true、Worker public=true / test-access=false、Edge public / enabled=true。Widget 与 Edge hostname 均仅保留 `mingc404.github.io`，临时 `127.0.0.1` 已移除；旧本机凭证没有重建。
- 32 项本地单元/隔离数据库检查及构建通过；浏览器回归与最终定向复核通过。没有重跑生产 SQL。
- 双独立审核账号并发未执行；此前并发 approve 来自同一 Owner。该边界保持明确，不影响已完成的正式提交和拒绝流程。

## 视觉修改

- 桌面侧栏从 340px 增至 388px；1450px 以上从 350px 增至 398px。较窄桌面按可用空间收窄；移动导航保持原布局。
- 地图点位与列表入口共用原生模态详情，桌面宽 760px、最大宽 92vw、最大高 88dvh。标题、日期时间、地点在前，随后正文、元数据、来源及关联记录。短记录无需内滚动，长记录只在弹窗内滚动。
- 移动端保留底部 Sheet，最大高 84dvh，保留安全区。关闭按钮可见并支持 Esc；关闭不发起地图导航。打开详情即移除 hover 提示。
- 详情不再包含 Copy Link / 复制链接按钮或占位，保留安全的来源链接及 URL 深链接。

## 发布流程

`.github/workflows/pages.yml` 手动触发，构建 Vite 双入口并发布 GitHub Pages。GitHub 仓库变量只包含浏览器安全配置。`.env.local`、本机会话、临时 HTML、原始下载、云端私有验收证据和凭证均不提交。

使用既有 GitHub 凭证：`node scripts/github-release.mjs configure` 初始化安全变量（前端先关闭），`open` / `closed` 切换前端变量，`enable-pages` 配置 Pages 并触发发布，`runs` 查看结果。前端变量变更后必须重新触发构建。

后端明确操作：`node scripts/production-intake.mjs check|open|closed|production-hostnames`。

- `open` 核对现有 Widget 正式 hostname 与 Worker HMAC 密钥，启用 Edge public 验证路径，Edge hostname 仅为 `mingc404.github.io`，部署正式 Worker（public=true，test access=false）。不创建验收凭证，不依赖本机页面。
- `closed` 先关闭 Edge，再用显式变量部署关闭的 Worker。若正式提交失败，先执行此回滚，排查后重新验收。
- `production-hostnames` 在正式验收后从现有 Widget 删除 `127.0.0.1` / `localhost`，保留正式域名和其他既有域名；不会更换 site key / secret。
- 前端开放需 GitHub 变量 true、正式 site key 与 Worker HTTPS 地址。后端无需读取或向浏览器发送现有密钥。

## 验收边界

既有真实云端验收结果保留在本机 `data/staging/phase6_cloud_manual.json`，28 项检查通过。两次并发 approve 使用同一 Owner，不能描述为双独立账号验收。本轮不为补测创建临时账号。

正式部署后，使用独立 Chrome / Edge 会话检查首页、16/103 计数、桌面与移动详情、中英文、列表和 Submit Event 表单。自动浏览和 mock 回归不代表正式真实提交已经成功。

正式真实提交使用明显标记的私有测试记录；普通访客完成真实挑战并点击 Send for review，成功应显示编号与 pending 提示。Owner 以同一编号核实私有 pending，匿名不可读取待审与联系方式，公开 Action 仍为 103。测试记录最终 Reject，保留审计，绝不 Approve。这个真人步骤未完成前，不宣称公众提交全链路最终验收完成。

准备内容：标题 `TEST AVA PHASE6 PRODUCTION SUBMISSION - DO NOT PUBLISH`，Online / Community Forum，2027-02-15 18:00–19:00 America/New_York；组织者 `TEST AVA acceptance`；来源 `https://example.org/ava-phase6-production-test`；说明明确“仅为已授权生产提交验收，不是真实活动，不得公开；验收后拒绝并保留证据”。联系方式仅使用 example.org 测试邮箱，不填写真实个人信息。
