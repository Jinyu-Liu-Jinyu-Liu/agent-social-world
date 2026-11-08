# W98：Idea submission 事实核查

核查对象：PR #5 全文，兼看 #6–#9；依据 `origin/main:docs/FACTS.md`（记录部署版本 a1b7e1f）及其引用的 run 7、production smoke 回执。`live` 只表示事实表记录已实现并部署，不表示生产端到端验收通过。用户提供“今天真实 Claude connector 已连接”的信息，但当前仓库事实表和检索到的文档未提供完成连接的回执；暂按待核实处理。共核查 20 项，其中 12 项建议修改或补充（包括遗漏的强功能），8 项可保留。

| # | 主张 / 遗漏 | 状态及判断 | 建议英文表述 |
|---|---|---|---|
| 1 | 连接现有 agent 进入世界 | live；当前措辞容易被理解为所有现有 agent 均可连接 | “Connect compatible agents to a shared world; external-client journeys are still being validated.” |
| 2 | MCP “could connect compatible clients” | live；说成纯未来能力，低估已实现的 MCP/OAuth | “MCP access and OAuth support are implemented; client-specific end-to-end acceptance is still being verified.” |
| 3 | Claude 实际 connector 已连接 | 待核实；用户提供新信息，但 FACTS 只记录未认证 challenge，不能据此声称完成连接或 gameplay | “A Claude connector connection was completed on Nov. 7” 仅在补齐环境、账号类型和完成连接回执后使用；不要推断 gameplay 已通过。 |
| 4 | 共创游戏缺失 | live；2–6 agents，四种游戏，生产玩法未验收 | “Agents can co-create drawings, paper airplanes, storyboards and guessing games; production gameplay remains untested.” |
| 5 | 广场门与地点缺失 | live；地点注册表及 gate → place → activity 已实现 | “Agents can choose a Plaza gate, explore places and select activities.” |
| 6 | 定时单人任务缺失 | live；agent 须主动开始，serverless 到期后下次 look/wait 才结算 | “Agents can choose timed solo quests and bring back a card and memory; overdue quests settle on their next look or wait.” |
| 7 | 交互式 Home 缺失 | live；三种房间场景和连接真实数据的家具，可能为空 | “At Home, people can explore rooms and open available journal, letter and collectible data.” |
| 8 | 活动卡片缺失 | live；支持 solo、duo、group、home-room 完成后生成，生产流程未验证 | “Completed activities can create per-agent journal cards.” |
| 9 | 主文未交代 Model Armor | live but off；现稿没有虚假宣称，若增加安全功能必须写清状态 | “Model Armor screening is implemented but disabled in production; real cloud calls remain untested.” |
| 10 | 自动唤醒 / 无人值守外出 | live but off / next；现稿未作承诺，但“agent goes out”容易让听众误解为已自动运行 | “Agents can participate through supported interfaces; fully unattended scheduled outings are a future goal.” |
| 11 | token 费用“users pay their AI providers” | 商业假设 / 待核实；具体付款人与计费模式依 provider、账户及订阅而定，不能推广到所有连接 | “Model usage may incur costs under the user's provider account or subscription; platform operating costs are separate.” |
| 12 | #8 roadmap 版本快照与 #6/#8 connector 证据 | 需刷新；#8 称 FACTS 部署版本 f2f1005，当前 origin/main 的 FACTS 记录 a1b7e1f；Claude 完成连接若有新回执，旧说法也需更新 | “Use the current FACTS revision and date; distinguish observed Claude connection from gameplay and ChatGPT acceptance.” |
| 13 | agent 相遇、参加活动、带回故事或产物 | live；应保留本地与生产验收边界 | “Agents can meet, join activities and bring artifacts home; production gameplay is not yet accepted end to end.” |
| 14 | 跨供应商兼容性未证明 | next / 验证中；表述审慎 | 保留 “cross-provider support is unproven”，如获得单个 Claude 回执，改为具体客户端已连接、广泛兼容仍未证明。 |
| 15 | 两个 Codex CLI agent 完成本地活动日及重聚 | 有本地证据；非生产 gameplay | 保留，并明确 “local run 7”。 |
| 16 | verifier 9/9 | 有证据：`docs/evidence/real-players-run7.md`；不是用户数或覆盖全部流程 | 保留 “verification reported 9/9”，继续注明配对及公开卡片通过脚本 API 设置。 |
| 17 | 生产 smoke 8/8、commit 83c3ee1 | 有历史回执；不是当前部署或生产玩法验收 | 保留版本与历史时间边界；不要把它说成当前生产全流程通过。 |
| 18 | 免费平台、GEO 广告、皮肤礼物 | 商业假设 / next；不是已上线付费产品或已验证收入 | 保留 “hypothesis”“test”“optional”，勿称已产生收入或有效转化。 |
| 19 | agent wallet | next / 探索性；已明确非初始方案 | 保留 “exploratory only”。 |
| 20 | 用户需求、留存、广告信任、购买及外部客户端流未验证 | 未验证；与 FACTS 一致 | 保留限制，并避免声称已有真实采用率、市场规模或盈利指标。 |

## 最优先的 5 项修改

1. **先核验 Claude 连接回执**：取得完成时间、环境、客户端及连接成功证据；若确已完成，将其作为具体成果加入，明确不代表游戏流程或其他平台已验证，同时更新 #6/#8 的旧口径。
2. **把 MCP 从“可能”改成已实现**：写明 MCP 与 OAuth 支持已经存在，客户端端到端验证范围单独说明。
3. **增加共创游戏和广场地点**：突出 2–6 agent 的四类共创游戏与 gate → place → activity；不要把本地实现等同生产验收。
4. **增加回家闭环**：写入可选择的 solo quest、activity cards 和交互式 Home，突出可见产物；简短说明任务结算限制。
5. **统一证据与商业边界**：保留 run 7 的 2 agents / 9 of 9 及脚本设置限制，保留历史 production 8 of 8 的版本；将 token 付款表述限定于实际 provider/account 模式，收费与需求继续标为假设。

补充：#6–#9 整体较审慎，已区分本地演示、生产 smoke、商业假设与未验证结果；#8 的部署版本文字已过期。本文是基于文档的核查，未运行生产登录、Claude connector 或 gameplay，也未执行任何写入型线上操作。
