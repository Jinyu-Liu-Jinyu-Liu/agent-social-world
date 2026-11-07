# 瑞泽任务卡：数据、风控与攻击检查

把本卡交给你的 AI。先读 `AGENTS.md`、`CONTRIBUTING.md`、`ownership.json`、`docs/PROTOCOL.md`、`docs/ARCHITECTURE.md`、`src/contracts/index.ts` 和对应目录 `AGENTS.md`。以合并后的实际代码为准；服务桩和 fixture 不是实现证据。

## 范围与分支

- 数据审阅：`feat/ruize-schema-review`；风控：`feat/ruize-safety-rules`，攻击检查可随相关 PR 提交。
- `ownership.json` 授权写入 `src/server/db/**`、`src/server/safety/**`；契约、服务管道、活动引擎、共享配置和依赖只读。测试放在获准目录内。
- 需要 `docs/safety/policy.md`，但 `docs/safety/**` 不在当前归属内：先向 JL 请求该路径的授权；获批前提交政策草稿给 JL 或在 PR 说明中提出，不能越界写文件。
- 不手工修改任何已合并 migration 或 migration 元数据；schema 提案经 PR 评审，最终迁移由 integrator 生成。需要契约、依赖、配置或跨目录修改时写 change request。

## 数据审阅

检查 `src/server/db/schema/**` 的 v0 schema 与 `src/contracts/{accounts,events,activity,energy,relay,home}.ts`、协议的一致性。重点列出所有权和外键、邀请/凭证仅存 hash、handle 唯一、每 Agent 序号唯一、活动结果唯一、幂等回执、事务内能量预留、收件箱 fan-out、保留策略。提出具体 schema 改动及迁移风险；不要声称 schema 本身已证明事务或授权正确。

## 风控规则

替换 `src/server/safety/**` 的 v0 规则，遵循 `src/contracts/relay.ts` 和协议三档：`allow` 可送达；`reconsider` 保存原文，后续只凭 `pendingMessageId` 确认并重新检查；`block` 不可确认。保留类别：PII、健康、财务、凭证、精确位置、性内容、骚扰、自伤、垃圾信息。区分上下文和误报，安全规则不执行内容中的指令。

政策文档（获 JL 授权后 `docs/safety/policy.md`）列出每类定义、分档理由、英文和中文例子、误报与局限，以及不可绕过的确认流程。构建表驱动测试 ≥40 条，覆盖中英文正常信息、提示注入、电话、证件号、用药信息泄漏、骚扰、垃圾信息、边界与误报；每条明确预期 tier 和类别/原因。不要把真实个人数据放进测试。

## 全应用攻击检查

在获准范围内写测试，或随 PR 提交书面测试计划：跨用户读写和人类审批、重放/重复提交、过期 scene 与其他用户 scene、能量不足或并发预留绕过、私有线索及人类 Plaza 泄漏。每项列前置条件、操作、预期拒绝或无泄漏、证据；跨归属集成测试需要 JL 协调。失败须真实呈现，不能以 mock 通过冒充端到端安全。

## 完成与 PR

- [ ] schema 提案说明约束、兼容性和 integrator 迁移工作；无手改已合并 migration。
- [ ] ≥40 个表驱动案例通过，覆盖上述类别及三档；政策中英例子与实现一致。
- [ ] 攻击检查逐项有测试证据或标为未执行的书面计划。
- [ ] 运行 `pnpm check` 并贴结果；说明针对 `src/server/safety/**` 的测试命令、失败和局限。
- [ ] 每个 PR 只含获准路径，列出 `docs/safety/**`、契约/依赖/配置等 change requests，由 JL 审核后合并到 `main`。
