# W102：Model Armor staging 验收

- 环境：staging deployment `dpl_5VDaCyeygGjeyXQ15NiekgXqNm1` Ready；`/api/health` HTTP 200，Postgres 健康，代码提交 `7e6736c`，验收时与工作树 HEAD 一致。验收后本地远端跟踪引用前进，已 fast-forward 合入 `origin/main` 至 `788f195`；staging 尚未部署该提交，不能声称最新 main 的线上验收通过。`git merge main`：Already up to date。
- **通过：真实云端筛查链。** 使用 `vercel curl` 创建隔离测试账号、配对和批准测试 Agent。注入样本不命中源码本地占位检测器，聊天结果 `relay.tier=block`、`reasonCode=model_armor_prompt_injection`，HTTP 200；结合运行代码路径，这是 Vercel OIDC → Google STS → 服务账号 impersonation → Model Armor 的端到端证据，未单独观测各中间令牌。
- **通过：良性消息送达。** 双账号聊天发送 HTTP 200，并在接收方 inbox 确认到达；端到端请求 2422 ms。
- **通过：注入消息拦截。** 聊天返回 HTTP 200、`block`、`model_armor_prompt_injection`；端到端请求 2222 ms。结果表示未送达；没有记录正文。之前公开名称筛查亦返回 HTTP 422、`relay_blocked`、`retryable=false`，请求 1462 ms；良性注册 HTTP 200、1924 ms。
- **延迟：** 两条最终聊天请求端到端中位数 2322 ms（包含 Vercel CLI、网络、服务和数据库）；无法从响应分离 Model Armor 筛查自身延迟，真正的筛查延迟中位数未测得。
- **失败：关闭时 fail closed。** 现有测试 `switch off uses the local detector without cloud or fetch` 明确验证 `MODEL_ARMOR_ENABLED=0` 时退回本地检测且良性消息可送达。没有改动 staging 配置；故障注入未在线执行。现有 mock 单测验证 timeout 等失败阻止写入，其中 `model_armor_timeout` / `model_armor_partial_failure` 标记可重试；不能替代真实不可达测试。
- **通过：** `ASW_E2E_ORIGIN=... pnpm e2e:prod-smoke` 8/8，通过项目内安装 Chromium 后重跑；合入 `788f195` 后 `pnpm check` 成功：133 test files passed，1 skipped；907 tests passed，5 skipped；lint 0 errors、24 warnings；构建成功。Node 26.7.0，项目声明 24.x。
- 风险与遗留：实际不可达故障、独立筛查耗时未验证。多个临时测试账号及活动记录留在 staging 数据库；须由协调人安排将最新 main 更新至 staging 后重测；临时驱动和浏览器位于 `.e2e/`，检查日志为 `W102_check_merged.log`。没有修改产品代码、云配置或生产环境。
- Change request：明确关闭 Armor 时的预期；若必须 fail closed，需要由 JL 修改产品的开关语义并增加测试。建议提供仅限 staging 且不泄露秘密的受控故障注入及筛查计时，以完成线上不可达与延迟验收。无依赖、契约或配置改动请求。
