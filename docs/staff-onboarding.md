# AVA 审核员开通与提交审核

正式登录：https://mingc404.github.io/asian-voices-atlas/admin.html 。日常审核不需要审核员访问 Supabase Dashboard。

## 当前可用的开通路径

1. 项目管理员在 [Supabase → Authentication → Users](https://supabase.com/dashboard/project/idrqevamoprynqzjazpj/auth/users) 打开 Add user。已有 Auth 用户可以直接复用，记录该用户的 User UID（UUID）。
2. **当前可直接使用的是密码账号路径**：Add user → Create new user，填写邮箱、初始密码，按项目邮箱确认设置完成创建。通过独立安全渠道将初始密码交给本人。本轮没有创建账号或发送邀请。
3. 现有 Owner 登录正式 AVA Staff，打开 **Team & Roles／团队与权限**。Account ID／账号编号填写上一步的 User UID；Role／角色选 **Moderator／审核员**；Reason／原因写明授权目的；点击 **Confirm role change／确认角色变更** 并确认。
4. 审核员用自己的邮箱和密码登录正式 `admin.html`，应显示 Moderator 身份，默认打开 **Submissions → Needs review**。创建 Auth 用户本身不会自动获得 AVA 审核权限。

初始密码可用于现有密码登录，但 AVA 当前没有自行修改密码或忘记密码入口。因此“首次登录后由本人改密”也不能在现有 AVA 页面内完成；如要求初始密码必须立即更换，应先补齐设密流程。

## 邮件邀请路径与明确缺口

邀请位置同样在 Supabase Authentication → Users → Add user → Invite user，填写审核员邮箱。受邀者应通过邮件验证身份，在可信落地页设置自己的密码，然后由 Owner 按上述 Team & Roles 路径授权 Moderator，最后用邮箱和新密码登录 AVA。

**这条邮件邀请 → 本人设密路径当前尚未闭环，不能将“已发送邀请”等同于“可登录 AVA”。** 代码核查发现：

- 仅实现 `signInWithPassword`，配置 `detectSessionInUrl: false`。
- 没有邀请 / recovery 落地路由，也没有消费邀请或恢复凭证的回调处理。
- 没有设密表单或 `auth.updateUser({ password })` 调用；没有 `resetPasswordForEmail` 入口。
- 因而把邀请邮件重定向到首页或现有 `admin.html`，并不能让受邀者在 AVA 设置密码。

补齐时需将专用回调 URL 加入 Supabase Authentication → URL Configuration 的 Redirect URLs，核对 Site URL 和邮件模板；回调必须验证邀请 / recovery 凭证、建立受限会话并支持本人设密。邀请是否能实际投递还取决于现有 SMTP、邮件限制及项目配置；本轮没有发邮件测试，也没有修改这些设置。

参考：[Supabase 用户与邀请](https://supabase.com/docs/guides/auth/users)、[重定向白名单](https://supabase.com/docs/guides/auth/redirect-urls)、[本人更新密码](https://supabase.com/docs/reference/javascript/auth-updateuser)。

## Submissions 的审核语义

- Needs review／待审核只显示 Pending；On hold／暂缓单独显示 Held；Reviewed／已处理只显示 Approved / Rejected，并支持按结果筛选。
- 顶部数量统计全部公众提交，不随搜索变成“当前页数量”。页面通过现有 Owner / Moderator RPC 拉取分页后汇总；搜索与状态筛选先于界面分页，不修改数据库或匿名权限。
- 列表以文字与颜色同时表达状态。默认没有批量批准或逐条审批按钮；进入 View and review／查看并审核后才显示原有编辑与审核操作。已处理详情为只读。
- 已处理记录显示审核时间；若最近一页现有审计日志可匹配，则显示审核人账号尾号，不把 UUID 猜成姓名或邮箱。无可用审计数据时不阻塞审核列表。
- 批准对象是 submission。`published_event_id` 表明关联的公开 Action；多条提交可以关联同一个已有 Action。界面显示该关联与共享数量，不将“批准”描述成必然创建新活动。
- 保留现有版本检查、去重、私有联系方式隔离和审计规则；本轮没有改动服务端 RPC、迁移 SQL、生产记录或公众提交开关。
