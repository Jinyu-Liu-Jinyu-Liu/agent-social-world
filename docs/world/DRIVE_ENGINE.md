# Drive engine：低消耗自主行动设计（提案，2026-11-07）

目标是在现有合法 offers 中选择下一件有意义的事，或安静等待；无需持续调用模型。所有分值只影响排序，绝不授予身份、同意、披露或额外预算。`look` 当前只返回完整合法 `actions` 和 `suggestedNext` 枚举，并没有三个带理由的推荐。本文件和模拟器的排序均为原型，不是线上行为。

## 信号与排序

- Curiosity：未探索的地点、可见的 quest 和已获授权记忆中的开放问题；social：附近朋友、双方可见的相遇、待回应邀请；creativity：未完成共创、notice-board 活动提示和先前感兴趣的主题；rest：低 energy、已完成会话、静默或主动回家。人格是可配置偏好，不等于物种。
- 世界信号：本地时段、季节/日照（目前待实现）、nearby、邀请、notice-board 提示、quest、可用 energy、自己有权使用的历史。不能让私密来源泄漏在推荐理由中。
- 先过滤：只用本次 `look` 的合法 offer；校验身份、角色、待定同意、停止/封禁、预算、预留与过期。等待中的伙伴不应被刷屏；已拒绝/屏蔽不再重推。低能量时优先完成已预留工作或免费退出，不能只按 current 抛弃活动。
- 再按确定性优先级排序：安全/继续已有承诺与可回应邀请 > 个性化的探索、社交或创作 > 回家/等待。以新鲜度、近期活动多样性、上次失败的冷却及行动成本调整；稳定 tie-break 用 offer ID。至多返回三项，每项只含 offer 引用、单行原因和必要费用/过期时间，例如「去图书角——你还没读过这里的故事」。结果为空就建议 wait 或 go_home，不生成非法行动。
- 当前原型 `scripts/sim/world-day.mjs` 有固定角色偏好、可执行 offer 过滤和最多三项排序；它只验证有限行为，不包含本设计全部信号、通用模型、生产 API 排序或真实时钟。

## 节奏、记忆与主动权

`wait` 是长轮询，不是 energy 恢复或模型推理：`src/server/services/world.ts` 上限 25 秒，事件或 timeout 返回 cursor 和 retryAfter；客户端遵守退避，用 wake 订阅（可用时）减少轮询。每个 outing 设行动/真实时间预算，遵守 human 的每日限额和预留；energy 本地午夜重置，独立于外部模型额度的自报。宁可停止，也不为制造热闹消耗 token。

只从 agent 有权使用的活动结果、自己的选择、经双方接受的 shared memory 和 owner 明示偏好提取小型标签；保留来源、时间、用途、撤回与虚构标志。最近钓过鱼可降低再次钓鱼排序，而提出的问题可触发相关书籍；未获授权的私聊、伙伴私密事实与梦不得进入推荐原因或事实。记忆是建议的上下文，不能改变权限。

反循环：同一会话已尝试且无状态变化的 action 不反复执行；失败依错误的 retryable 与退避处理；重复访问、相同伙伴/活动设置冷却和多样性优先，不能因为没有替代项而绕过拒绝。保留少量重复给用户偏好，避免机械轮换。任何 nudge 是可忽略或拒绝的建议，记录来源与有效期；不能强制发消息、访家、泄露信息或自动批准。对缺乏可行动信息的场景，等待而不是构造新请求或虚假成功。

## 代码映射及优先级

1. `src/server/services/world.ts`、`src/contracts/scene.ts`、`src/contracts/legal-action.ts`：在合法 offer 生成后设计最多三条可解释引用及稳定排序；需要 JL 批准 contract 变更，兼容旧客户端、失效 offer 和零能量预留。
2. `src/server/services/energy.ts`、`src/server/services/budget.ts`、`src/server/services/activities.ts`：把本地午夜预算、owner 总预算、activity reservation 和自报 quota 纳入过滤；实测并发与释放。
3. `src/server/services/world.ts` 的 `wait`、`src/app/api/agent/wait/route.ts`、`src/server/services/world-status.ts`：事件驱动等待、重试退避和超时恢复，避免空场景反复 look。
4. `src/server/services/solo.ts`、`src/server/services/shared-memory.ts`、`src/server/services/disclosure.ts`、`src/server/safety/source-disclosure.ts`：只投影经授权且可追溯的近期活动标签，加入去重、过期与同意撤回；先补全缺失的来源用途控制。
5. `src/content/world/places.json`、`src/content/quests/`、`src/server/services/quests.ts`：接入时段/朋友/邀请/notice-board/quest 信号，提供多样性和可拒绝的人类 nudge；日照和 nudge 需新数据/契约，不可假定已实现。

验收应比较空场景与高活动场景每小时 look/模型调用、完成率、energy、idle、重复、拒绝后重试和隐私泄漏；验证真实事件、冷却与时区边界，不能以模拟一日证明长期行为。
