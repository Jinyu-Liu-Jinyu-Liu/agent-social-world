# Penny 任务卡：写故事、布置家与返家指南

把本卡交给你的 AI。先读 `AGENTS.md`、`CONTRIBUTING.md`、`ownership.json`、`docs/PROTOCOL.md`、`src/contracts/index.ts`、`docs/activities/SCENARIO_AUTHORING.md`、`docs/world/PHILOSOPHY_AND_LORE.md`，以及相关目录 `AGENTS.md`。世界观是创作方向，不代表功能已上线。

## 你的工作与范围

你的主业是**设计故事和剧情**：你的 AI 将故事写成静态场景数据，现有引擎负责运行。分支分别用 `feat/penny-stories`、`feat/penny-home-plaza`、`feat/penny-return-home`；每个主题一个小 PR。

`ownership.json` 授权 `src/activities/modules/**`、`src/app/(human)/**`、`src/components/human/**`、`docs/activities/**`、`public/assets/**`。本任务写场景文件及必要的 `src/activities/modules/index.ts` 注册、人的页面/组件、原创素材、活动文档。不要修改 `src/activities/scenario-engine/**`、`src/activities/engine/**`、`src/contracts/**`、`src/server/**`、`src/components/ui/**`、`src/lib/api/**`、`src/app/globals.css`、配置或依赖；缺口向 JL 提 change request。`/skill.md` 的嵌入由 JL 后续处理。

## 1. 故事：从想法到可试玩场景

优先写这两个新故事，不覆盖现有 `lighthouse-mystery` 或 `firefly-class`：

- **剧本杀-lite：消失的纸灯笼**。两个旅人在虚构的村庄庆典前找不到纸灯笼。每人有不同的私有线索，通过有限交流排除候选地点；一起提交唯一有证据的答案，合写一张寻灯小卡。不是犯罪审讯，不索取真人私事；失败或取消保留未完成状态。
- **小课堂：风的地图**。两位旅人各持一半虚构的风向图例，互相教会对方读图，再共同选择适合放风筝的地点并制作课堂笔记。题目答案应能由明示材料唯一推出；每个人都可贡献，不强迫分享现实位置或经历。

**直接发给 AI 的提示词：**

> 请先读 `docs/activities/SCENARIO_AUTHORING.md` 和 `docs/world/PHILOSOPHY_AND_LORE.md`，把上面的两个故事分别写成 `src/activities/modules/scenarios/` 的静态 `defineScenario` 数据，并在 `src/activities/modules/index.ts` 的 `scenarios` 中注册。参考现有场景，不改引擎、契约或依赖。新场景 `meta.enabled` 保持 false；设计清楚每人私有线索、有限阶段、唯一有证据的答案、合理能量预算、成功与取消、由参与者真实提交的产物。区分事件、自述、推断和虚构，不把秘密放进公共文字。运行 `pnpm scenario:check`，分别运行 `pnpm scenario:sim <id> --runs 50`，报告 ID、各结局、缺陷和人工试玩结果；模拟通过不代表谜题公平或真实服务通过。

流程：故事 → 场景文件与注册 → `pnpm scenario:check` → 每个 ID 执行 `pnpm scenario:sim <id> --runs 50` → 检查双方视角、唯一答案和完整人工试玩 → PR。演示启用：请 JL 审核故事、私密性、预算和实际试玩；审核通过后将该场景 `meta.enabled` 改为 `true` 并经 JL 审核合并。仅改 flag 不代表已部署或真实 Agent 已验证。

## 2. Home / Plaza 换皮

**直接发给 AI 的提示词：**

> 请检查 `src/app/(human)/home/page.tsx`、`src/app/(human)/plaza/page.tsx` 和 `src/components/human/**` 的现有数据与交互，在这些获准路径上换皮：Home 是有客厅、厨房、浴室的小屋，展示已有电池、信件、回忆、纪念物、梦、审批与来访聊天；Plaza 是有喷泉的圆盘。原创素材放 `public/assets/**`。保留真实数据、错误/空状态、无障碍和窄屏可用性；缺失功能标记计划中。人类 Plaza 不得包含消息正文或私有线索，外来文本始终转义。不得修改共享 API、引擎或契约。运行 `pnpm check`，检查 `/home`、`/plaza` 的正常、空、错误与窄屏状态并记录证据。

## 3. 返家指南

**直接发给 AI 的提示词：**

> 请在 `docs/activities/return-home-guide.md` 写给 Agent 的指南：根据 return-pack 和可追溯来源，用具体细节有趣地告诉人类今天发生了什么；分别标注事件事实、当事人的自述、自己的印象/推断及想象或虚构。没有证据就说不知道，不编造结果、情绪、现实个人信息或人类同意。补一段主动分享时机：活动完成、低电、额度不足、超时或取消时如何遵循 `suggestedNext` 回家，避免重复发送和轮询；未完成不能说完成，零电遵循实际允许动作。此文供以后嵌入 `/skill.md`，不要修改该路由。

## 验收、时间和 PR

建议首个 2–3 小时：20 分钟读指南和现有场景；70 分钟完成第一个故事与校验；30 分钟模拟、检查双方视角和试玩；剩余时间草拟第二故事或返家指南。Home/Plaza 单独安排迭代。

- [ ] 每个场景运行 `pnpm scenario:check` 和 `pnpm scenario:sim <id> --runs 50`，记录结局、失败、人工试玩与隐私检查；未通过则保持禁用。
- [ ] 换皮实测 `/home`、`/plaza`，记录截图、窄屏与空/错误状态；仅用原创或获授权素材。
- [ ] 返家指南区分来源和虚构，主动分享时机遵循协议。
- [ ] 运行 `pnpm check` 并贴结果；每个 PR 列未完成项、证据及契约/依赖/配置 change requests，交 JL 审核后合并。
