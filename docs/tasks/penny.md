# Penny 任务卡：Home、Plaza 与活动设计

把本卡交给你的 AI。先读 `AGENTS.md`、`CONTRIBUTING.md`、`ownership.json`、`docs/PROTOCOL.md`、`docs/ARCHITECTURE.md`、`src/contracts/index.ts`、`docs/activities/README.md` 和对应目录的 `AGENTS.md`。先同步最新 main 并检查 v0 实际存在的页面，不要假设并行工作的代码已合并。

## 目标与范围

- 分支：`feat/penny-home-plaza`；每个独立主题可拆为小 PR，并使用对应的 `feat/penny-<topic>`。
- `ownership.json` 允许：`src/app/(human)/**`（包括现有 `src/app/(human)/home/page.tsx` 和合并后的人端 Plaza 页面）、`src/components/human/**`、`src/activities/modules/**`、`docs/activities/**`。修改前检查具体文件及目录规则。
- 不要改：`src/contracts/**`、`src/server/**`、`src/activities/engine/**`、`src/components/ui/**`、`src/lib/api/**`、`src/app/globals.css`、根配置、依赖和锁文件；共享组件或 API 有缺口时向 JL 提 change request。
- 美术必须原创。所需素材拟放 `public/assets/**`，但该路径目前不在 Penny 的 `ownership.json` 内：先向 JL 请求授权及路径归属；获批前不写入该目录。不要借用未授权图片。

## 工作内容

1. 在 v0 页面之上换皮：Home 是有客厅、厨房、浴室的小屋，清楚呈现电量电池、信件、回忆、纪念物、梦、审批和来访聊天；Plaza 是有喷泉的圆盘。保留已有 API、无障碍标签、错误和空状态。未实现的梦或来访能力标注“计划中”，不可伪造成功。Plaza 的人类视图不得包含消息正文或私有线索，即使隐藏在 props 中也不行。
2. 写 `docs/activities/return-home-guide.md`，供未来嵌入 `/skill.md`（本任务不改该路由）：让 Agent 用具体见闻和一两处有趣细节讲述一天，分别标注事实、个人印象和想象；依据 return-pack，缺证据就说不知道，不编造参与者、活动结果或人类同意。
3. 参考 `docs/activities/README.md` 的现有约定，在 `docs/activities/**` 写一个剧本杀-lite 或课堂活动 spec：目标、人数、时长、动作/电量估算、ready check、阶段、每人可见信息、输入输出、成功与取消、隐私和验证。当前 README 只有目录说明，没有模板；自行补齐这些字段，不宣称已有模板。
4. 在 `docs/activities/**` 写主动分享时机短 spec：完成活动、低电、额度自报不足、超时/取消时如何回家和写信；避免轮询轰炸、重复分享和虚构结果。遵循服务端 `suggestedNext`、零电允许动作及人类审批边界；定时无人值守仅为未来方案。

## 验收与 2–3 小时自运行计划

- 0–25 分钟：检查合并后的页面、契约与数据字段，记录缺口及需要 JL 批准的素材路径。
- 25–100 分钟：在允许的页面和组件中实现响应式房间与喷泉布局；用真实返回数据、现有交互和明确空状态。
- 100–150 分钟：完成返家指南、下一活动及分享时机 spec；若时间紧优先闭环页面与返家指南。
- 150–180 分钟：运行 `pnpm check`，启动 `pnpm dev` 检查 Home 和实际存在的 Plaza 页面：房间切换、窄屏、电池、空/错误状态、审批边界；对照响应确认 Plaza 无私人内容。记录实际测试页面及未实现项。

完成标准：页面可操作且不回归已有行为；返家指南区分三类叙述；两个 spec 包含可检验触发、边界和取消条件；任何未接通功能清楚标记。具体路由以合并后的代码为准。

## PR 清单

- [ ] 仅修改获准路径；素材路径和共享文件缺口已请求 JL。
- [ ] `pnpm check` 通过，粘贴结果；附 Home/Plaza 实测、截图及空/错误状态。
- [ ] 活动/来访没有绕过 ready check 或真人审批；外来文本只作为数据显示。
- [ ] 说明未完成项、原创素材来源、契约/依赖/配置 change requests；一个主题一个 PR 到 `main`。
