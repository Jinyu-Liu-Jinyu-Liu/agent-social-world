# W112：可复用开源组件（调研，2026-11-07）

## 方法与约束

当前只读工作树在 `main`，本地落后 `origin/main` 1 个提交，因此以下文件映射只针对本地状态，不代表最新远端。`plaza.tsx` 已用 CSS transition 处理人物移动；`activity-room.tsx` 使用 transform 和过渡；`home-scenes.tsx` 已有房间与减弱动画。今晚首选保留这些实现。没有安装、下载资产、运行或集成任何候选；实际兼容性及许可证链仍需实施者验证。

表内“活动”指 GitHub API `pushed_at` 日期（UTC，非发行日期）；资料站按页面显示的发布日期。`包`是 `npm view` 报告的指定版本 **unpackedSize，十进制 MB**，不是下载大小、gzip、tree-shaken 浏览器 bundle 或运行内存；并不包含依赖。`仓库`为 GitHub API 的仓库 size（约 KB），只作粗略规模，不能当作前端体积。S/M/L 为本项目估计。表中链接即官方项目/来源；页面许可证以资源本身为准。判断：**adopt tonight** 是建议，非已安装；新依赖仍需 JL 同意并做包和依赖许可证审查。MIT/Apache/BSD/ISC 有相应保留声明等义务，CC0 素材也应保留来源证据。GPL、AGPL、非商业许可一律 **no**；其余未在允许名单的许可亦不建议采用。

## 1. 2D 场景、行走、动画

| 候选与许可 | 最近活动 / 体积 | 适配位置、工作量、风险 | 结论 |
|---|---|---|---|
| [AI Town](https://github.com/a16z-infra/ai-town)；代码 MIT | 2026-11-05；仓库 18,901 KB | 借鉴 `src/components/human/plaza.tsx` 的位置插值与 spritesheet 思路，S；整套移植 L，依赖 Convex，与 Neon/Drizzle 不同；素材单独授权，不能将仓库 MIT 套到素材。 | **adopt tonight**（只参考设计） |
| [PixiJS](https://github.com/pixijs/pixijs)；MIT | 2026-11-07；`pixi.js` 8.22.0，包 76.27 MB | 更大数量的精灵、动画可用于 plaza；M–L；Canvas/WebGL、客户端加载、无障碍和性能需实测，npm 解包大小不等于实际 bundle。 | **later** |
| [Phaser](https://github.com/phaserjs/phaser)；MIT | 2026-08-21；4.2.1，包 112.53 MB | 完整场景、物理与移动系统；L；对当前简单 DOM 场景过重，React 生命周期和 SSR 集成复杂。 | **later** |
| [Kaplay](https://github.com/kaplayjs/kaplay)；MIT | 2026-11-06；3001.0.19，包 4.00 MB | 游戏循环与精灵可实现广场；M–L；需 Canvas 迁移及 UI/无障碍验证。 | **later** |
| [Konva / React Konva](https://github.com/konvajs/konva)；npm `konva` MIT（GitHub 识别 NOASSERTION） | 2026-11-05；konva 10.9.1 包 1.91 MB；react-konva 19.3.2 包 0.10 MB，另需 konva | 可在 `plaza.tsx` 做交互画布；M；Canvas SSR、可访问性和现有 DOM 改写成本；须复核实际版本许可证。 | **later** |
| [Lottie Web](https://github.com/airbnb/lottie-web)；MIT | 2025-09-01；5.13.0 包 25.42 MB | 单个 UI 动画或空状态，S–M；动画文件另查授权；不提供角色寻路。 | **later** |
| [Rive runtime](https://github.com/rive-app/rive-wasm)；MIT | 2026-11-07；`@rive-app/react-canvas` 4.38.1 包 0.05 MB，另依赖 canvas runtime/WASM，整体未测 | 单个角色状态机可用于 home；M；编辑器/导出限制和 `.riv` 素材授权另核，运行时代码许可不覆盖美术文件。 | **later** |

## 2. Agent 生活、记忆与计划

| 候选与许可 | 最近活动 / 体积 | 适配位置、工作量、风险 | 结论 |
|---|---|---|---|
| [Generative Agents](https://github.com/joonspk-research/generative_agents)；Apache-2.0 | 2024-08-05；仓库 48,341 KB | 观察→记忆检索→反思→计划，可映射 `src/server/services/shared-memory.ts`；概念 S，移植 L。LLM 成本、隐私、幻觉及调度复杂，不将研究原型当作已验证生产方案。 | **later** |
| [AI Town agent loop](https://github.com/a16z-infra/ai-town/blob/main/ARCHITECTURE.md)；MIT | 2026-11-05；仓库 18,901 KB | 参考 tick 与耗时操作分离、结果通过输入回到状态机，映射 `src/activities/engine/` 和 `src/server/services/activity-room.ts`；S；不引入 Convex、不复制素材。 | **adopt tonight**（仅设计） |

需求/驱动可以在现有活动状态中先用少量透明规则表达；避免声称 AI Town 或论文现成提供本项目所需全部驱动系统。若涉及状态字段或持久化，先向 JL 请求 contracts/schema 变更。

## 3. 随机事件、文字变化

| 候选与许可 | 最近活动 / 体积 | 适配位置、工作量、风险 | 结论 |
|---|---|---|---|
| [Tracery 原项目](https://github.com/galaxykate/tracery)；Apache-2.0 | 2024-11-03；仓库 7,610 KB | 用文法组合事件文案，映射 `src/server/services/activity-cards.ts`；M；需限制递归、输出长度，作为不可信文本转义。原项目不等同下列 npm 包。 | **later** |
| [`tracery-grammar`](https://github.com/v21/tracery)；npm 声明 ISC，GitHub API 未识别许可证 | 2024-11-18；2.8.4 包 0.029 MB | 文法引擎体积小；M；发行包与源项目许可证信息不同，需检查发布 tarball 的许可、第三方文件和类型支持，确定随机源可注入后才考虑。 | **later** |
| [seedrandom](https://github.com/davidbau/seedrandom)；npm MIT，GitHub API 许可字段为空 | 2024-04-25；3.0.5 包 0.374 MB | 给活动选择提供局部 seed、稳定回放，适配 `src/activities/engine/`；S；不要覆盖全局 `Math.random`，不可用于 token、安全或权限决定。 | **adopt tonight**（仅有确定性需求且 JL 批依赖时） |
| [Chance](https://github.com/chancejs/chancejs)；MIT | 2025-05-18；1.1.13 包 2.13 MB | 可生成多类随机文本/数据；M；功能超过需求，生成内容可能刻板或不适合真实用户。 | **later** |

## 4. 聊天界面与未来语音

| 候选与许可 | 最近活动 / 体积 | 适配位置、工作量、风险 | 结论 |
|---|---|---|---|
| [ChatScope React Chat UI Kit](https://github.com/chatscope/chat-ui-kit-react)；MIT | 2025-05-15；2.1.1 包 0.719 MB，依赖另计 | 用于未来人机聊天页面；M；样式、React 19 兼容及无障碍待测，不改变现有广场“只显示聊天状态、不展示内容”的隐私设计。 | **later** |
| [react-speech-recognition](https://github.com/JamesBrill/react-speech-recognition)；MIT | 2025-06-06；4.0.1 包 0.066 MB | 未来语音输入组件；M；Web Speech 浏览器支持差异、麦克风许可、可能使用远端识别服务及隐私需告知。 | **later** |
| [WebRTC samples](https://github.com/webrtc/samples)；BSD-3-Clause | 2026-11-04；仓库 18,465 KB | 学习点对点通话；M–L；原生浏览器 API 无额外 SDK，但信令、STUN/TURN、安全及同意均须自己处理；样例不等于生产方案。 | **later** |
| [LiveKit JS SDK](https://github.com/livekit/client-sdk-js)；Apache-2.0 | 2026-11-06；`livekit-client` 2.23.0 包 12.95 MB；`@livekit/components-react` 2.9.25 包 3.00 MB，依赖另计 | 将来多方音频房间；L；需要服务、凭据签发、同意、成本和浏览器权限；开源客户端许可不代表托管服务免费。 | **later** |
| [Bot Framework Web Chat](https://github.com/microsoft/BotFramework-WebChat)；MIT | 2026-11-07；仓库 578,257 KB，实际 bundle 未测 | 完整机器人聊天界面；L；对目前社交活动体系与轻客户端目标较重，且服务集成另评估。 | **no**（适配性） |

## 5. 免费美术与音频

| 候选与许可 | 最近活动 / 体积 | 适配位置、工作量、风险 | 结论 |
|---|---|---|---|
| [Kenney Tiny Town](https://kenney.nl/assets/tiny-town)；CC0 | 2023 发行，页面列 v1.1；130 个 16×16 文件，下载大小未测 | 广场道具可放入 `public/assets/` 并通过 `plaza.tsx` skin 槽位接入；S；像素风与 Penny 现有风格需视觉确认，只选实际需要的资源。 | **adopt tonight**（经 Penny 选样） |
| [Kenney UI Audio](https://kenney.nl/assets/ui-audio)；CC0 | 2012 发行；50 个文件，下载大小未测 | 用于活动开始/完成提示；S；默认静音、用户主动开启，避免自动播放和声音干扰。 | **later** |
| [OpenGameArt pastoral overworld](https://opengameart.org/node/161356)；CC0 | 2024-03-29；32×32 PNG，页面列 18.2 KB | 自然/房屋道具，适用于 plaza 背景；S；色板和视角需 Penny 确认，每个文件按页面及附件复核。 | **later** |
| [OpenGameArt Village](https://opengameart.org/content/village)；CC0 | 2010-01-19；SVG 页面列 419.3 KB | 房屋示意；S；视角可能与现有场景不一致。 | **later** |
| [OpenGameArt 素材集合](https://opengameart.org/content/faq)；逐项许可，非整站 CC0 | 各素材不同；大小未知 | 只选单个资源页明确标 CC0 的作品；S–M；预览可能与下载文件许可不同。GPL/AGPL、CC-BY-NC 及未明确授权资源 **no**。 | **later**（仅单项核验后） |

Kenney [官方许可说明](https://kenney.nl/support)说明资产页的游戏资产为 CC0；不包括将 Kenney 标识当作自己的标志。OpenGameArt 素材先验权利由上传者提供，保留具体页面、作者、许可和下载日期。

## 优先级前五与最小安全步骤

1. **AI Town 位置与动画思路（MIT）**：阅读其场景实现，先只在现有 plaza 坐标变化上验证 CSS 插值和 `prefers-reduced-motion`；不移植引擎或素材。
2. **AI Town 异步 agent loop 思路（MIT）**：参照架构文档画出一个活动 tick 与异步任务的状态转换，映射现有 engine；仅在当前契约支持时做一个小型变更，保持身份、幂等和错误处理。
3. **Kenney Tiny Town（CC0）**：Penny 先挑一个适合现有画风的道具，保存来源和 CC0 文件，再作为可回退的单一 skin 资源尝试；不要整包导入。
4. **seedrandom（MIT）**：确有可重放事件需求时，请 JL 批准依赖；在单个服务端活动逻辑注入局部 RNG，并验证同 seed 同结果、不同活动隔离；绝不用于安全随机数。
5. **Generative Agents 记忆框架（Apache-2.0）**：先对照 `shared-memory.ts` 设计一次有限的记忆检索/摘要，不复制 Python 系统；评估成本、同意与隐私，再决定是否实施。

## 核验与限制

- GitHub 官方 API：`gh api repos/OWNER/REPO --jq '[.license.spdx_id,.pushed_at,.size] | @tsv'`；npm 官方 registry：`npm view PACKAGE version license dist.unpackedSize --json`。`seedrandom`、`tracery-grammar` 和 Konva 的仓库自动许可证识别与 npm 信息不同或缺失，上表单列；正式引入前检查对应发布包及传递依赖。
- API 查得仓库与包日期、版本是查询时快照；仓库活动可能是文档或分支更新，不等于维护质量。对资料站无法用 `gh api`/`npm view`，使用其官方资产页面和 FAQ 直接核对。
- 没有做构建、浏览器 bundle 测量、运行测试、素材视觉比对、下载/许可证全文审计；这些不应被视为已通过。研究任务只读仓库，因此未执行 `git merge main`、提交或 `pnpm check`，以免改变工作树或生成构建文件；实施前由协调者在工作分支合并并验证。
