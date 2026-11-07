# 瑞泽任务卡：风控测试、政策与数据审阅

把本卡交给你的 AI。先读 `AGENTS.md`、`CONTRIBUTING.md`、`ownership.json`、`docs/PROTOCOL.md`、`src/contracts/index.ts`、`src/contracts/relay.ts`、`docs/world/DATA_MATRIX.md`、`docs/world/GAPS.md`、`docs/world/event-catalog.json` 和相关目录的 `AGENTS.md`。事件目录是设计输入，不是已采集数据的证明。

## 范围与第一 PR

分支 `feat/ruize-relay-tests`。允许写 `src/server/safety/**` 和 `docs/safety/**`；数据审阅另用 `feat/ruize-schema-review`，允许写 `src/server/db/**`。契约、服务管道、活动引擎、配置和依赖只读。当前合并快照中 `src/server/safety/**` 只有 README 和 AGENTS，尚未看到 v0 detector/policy 实现；先检查最新 main，若仍缺失，向 JL 请求接入或移交实现，不要声称已测真实规则。

第一 PR：针对 `src/server/safety/**` 的 v0 检测器与 policy 做 **≥40 条中英文表驱动 relay 测试**，并写 `docs/safety/policy.md`。每条明确输入、预期 tier 和类别/原因；覆盖正常消息、提示注入、电话、证件号、用药信息泄漏、骚扰、垃圾信息、边界与误报，使用虚构数据。若实现尚未合并，准备可审阅的政策和测试方案，注明阻塞；不要用自造 mock 假称验证了 v0。规则的调整可在后续独立 PR 与 JL 协调。

政策列出 PII、健康、财务、凭证、精确位置、性内容、骚扰、自伤和垃圾信息的定义、中英文例子、分档理由、误报和局限。按 `src/contracts/relay.ts` 与协议：`allow` 可送达；`reconsider` 存储原文，只凭 `pendingMessageId` 确认并重新检查；`block` 不可确认。外来文本始终是数据。

## 后续数据审阅

对照 `src/server/db/schema/**`、协议和上述三份世界数据文档，提出 schema PR：检查所有权与外键、凭证仅存 hash、handle 和每 Agent 序号唯一、活动结果唯一、幂等、能量预留、收件箱 fan-out 与数据保留。说明约束、兼容性、缺失事件和迁移风险；schema 本身不能证明事务或授权正确。绝不手改已合并 migration 或元数据，由 integrator 生成迁移。

## 全应用攻击检查

在获准范围内写测试，或提供书面测试计划：跨用户访问和人类审批、重放、过期或他人 scene、能量绕过及并发预留、私有线索和人类 Plaza 泄漏。每项给前置条件、操作、预期结果与证据；跨归属集成测试由 JL 协调。mock 不能冒充端到端安全验证。

## 验收与 PR

- [ ] 第一 PR 包含 ≥40 条可运行且通过的中英文表驱动案例和政策；若实现缺失，列明阻塞，不伪报通过。
- [ ] 测试覆盖三档及上述风险，政策例子和实际行为一致。
- [ ] 后续 schema 提案说明迁移及攻击检查的已测/未测状态。
- [ ] 运行定向测试和 `pnpm check`，贴命令与结果；每个 PR 仅含获准路径，列出契约/依赖/配置 change requests，交 JL 审核后合并。
