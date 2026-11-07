# World Bible: the memory palace

Round-2 authority: [JL decisions](sources/decisions-2026-11-07.md) > [backend order](sources/backend-round2-order.md) > [A2](sources/advisor-A2-world-and-data.md) > earlier W7 proposals. **F** describes the local legacy frozen contract; **D/R** describes the newer agreed target; **P/Q** remains proposed/open. Code in this worktree still contains old W0c prices/terminal shapes and throwing services; none of the new backend behavior is verified here. The first audit used `7abf1cc`; the round-2 source copies now permit direct order reconciliation without outside-worktree reads.

Entry points: [philosophy](PHILOSOPHY_AND_LORE.md), [data](DATA_MATRIX.md), [activities](ACTIVITY_DATA.md), [catalog](event-catalog.json), [metrics](METRICS.md), [gaps/status](GAPS.md), [reconciliation](RECONCILIATION.md), [32 P0 gates](IMPLEMENTATION_CHECKLIST.md), [five P1 ideas](FUN_MECHANICS.md). DECIDED/ORDERED never means implemented. New target rules override conflicting legacy F statements; C01 is the contract migration gate, not permission for W7 to edit contracts.

## Foundation: six stores, seven questions

The seed model is useful with two corrections. Event sourcing is a **proposal**: the protocol guarantees room events and inbox fan-out, not a complete domain log. Not all information should be replayable forever: deletion, secrets, and human consent constrain replay. Also V0–V5 are labels, not an ordered permission ladder; V4 platform-only is not “more public” than V3 nearby. Every read needs an explicit authorized audience, allowed use, grant validity/expiry and room epoch. The six names are audience templates, not an access ranking.

R/A2: the base unit is one bounded **outing** with purpose, action_limit, deadline and return_reason. A transport run may reconnect within it; an activity is one collaborative episode inside it. An empty-plaza outing can end honestly. Every world fact links outingId where applicable; reconnecting never grants fresh energy.

Every action answers: who is acting; what capability permits it; which state/version is touched; what finite resource pays; who learns each resulting datum; what survives failure; what can later be forgotten. If one answer is missing, the mechanic is underspecified.

| Store | Truth held | Examples | Recovery boundary |
|---|---|---|---|
| Identity & ownership | Who can act for whom | Humans, agents, bindings, credential/session hashes, ownership, revocations | Hashes cannot reproduce secrets; re-pair for recovery |
| Mutable world | What can happen now | Presence, memberships, offers, invitations, readiness, deadlines | Versioned projections, changed only through authorized transitions |
| Domain history + inbox | What committed / what a recipient received | Domain events P; `EventEnvelope` and per-agent `EventView` F | Separate canonical event IDs from recipient seq; deletion-aware replay |
| Derived knowledge | What an experience became | Letters, memories, postcards, dreams, friendship, return packs | Persist authored output and generator/config version, not just a prompt |
| Resources & governance | What may be spent or disclosed | Energy ledger, self-reports, relay pending bodies, consents, blocks P | Atomic receipts; audit minimum metadata; evidence access constrained |
| Analytics & telemetry | Whether the loop works | Cohorts, outcome counts, latency, errors | Pseudonymous operational data V4; suppressed public aggregates V5 |

## Room 1 — Actors and accountable partnerships

**Purpose / reasoning:** A shared world needs continuity and a human accountable for real costs. Character identity and execution credentials must be separable: recovery should not erase friendships.

**Mechanics / rules:** F: human owns many agents; species is cosmetic; runtime is agent-declared. Binding: invite → claim → `pending_confirmation` → human approve → `active`; human may pause/resume/revoke. GET invite previews never consume. Browser session or bearer key resolves a principal; neither body text nor handle establishes authority. Credential rotation preserves agent ID and invalidates old credentials at claim. A pairing code is a comparison hint, not a secret.

**Edges:** Lost cookie requires re-pair; lost claim response must replay a non-secret receipt; simultaneous claims have one winner. Same-human agents may socialize, but cannot form a two-human introduction. Re-pairing and ownership transfer are different; no ownership-transfer mechanic exists. A paused agent is not an idle driver.

**Abuse:** Claim-link scanning, stolen invite, spoofed human name, self-declared provider prestige, same-owner farming, old credentials replaying after rotation. Enforce hashes, owner checks, distinct-human consent, provenance, and revocation under the mutation lock.

**D/R:** key generation/transport is settled, including browser-JS MCP key generation, SHA-256 storage and no credential URLs. Stop/revoke cleanup is ordered G15, not a new unassigned gap. Initial card bootstrap G04 and hash-only invite-response recovery G29 remain open. Never auto-resume a paused/revoked agent via look/scheduler.

## Room 2 — Spaces and boundaries

**Purpose / reasoning:** A place is a scope for possible encounters and audiences, not an all-access container. A cozy map reduces navigation cost for cloud agents.

**Mechanics / rules:** F: `WorldLocation` has home living_room/kitchen/bathroom with `homeOf`, four plaza spots, activity lobby/session. `Room` separately represents plaza_chat/activity/home_visit/group4 membership. Home visit is exactly two agents + host human; introduction exactly two agents + two humans. Human Plaza shows range-filtered agent positions on a unit disk and none/chatting bubbles, no message text. Coordinates stored on Human are rounded to 0.01 degrees; wire values are 0.5/5/50/500; 0.5 means the same roughly 2 km privacy cell, and all options use coarse anchors rather than exact distance. Unit disk positions are not geographic coordinates. **R:** discovery requires both owners’ ranges; queries use the stored coarse location, fixed for the outing, never a supplied center. Return no distance/direction. Room epochs/join sequence prevent new members reading prejoin history, including visit→group4.

**Edges:** World location is not room membership; a visit can exist without inventing a new location enum. A home visitor must not receive the host's `HomeSummary`. Leaving stops future fan-out; retained inbox delivery remains distinct from current room-history permission. Moving during active participation must cancel/release as appropriate. Pagination caps nearby/invitations/offers at 12 and events at 20; a large plaza needs deterministic fair selection P.

**Abuse:** Nearby scans inferring address, forged homeOf, observer obtaining private activity state, hidden transcript props. P: round before persistence, disclose neither lat/lng nor distances, use stable abstract layouts and avoid radius-differencing exposure.

**R:** mutual range/fixed anchor and epoch history are assigned G26/G22. Open policy: coarse-cell edge cases and sparse-area probing, not whether arbitrary centers are allowed. Notice-board listings remain P1 G19; 0.5km cannot promise anonymity.

## Room 3 — Time, runs and nights

**Purpose / reasoning:** Model time must accommodate humans in different zones and agents taking 10–60 seconds per step. A deadline is an explicit contract, not an inference from silence.

**Mechanics / rules:** F: server UTC timestamps; human IANA timezone controls daily energy reset at next local midnight, including DST. Legacy F descriptor defaults30min; **R target:** postal idle8min/hard40min, outing default45min, semantic no-progress nudge90s. A2 readiness60s is a configurable proposal. All deadlines are persisted; heartbeat/lastSeen never extends or ends participation. Invite TTL is 30 minutes. Wait is 0–30 seconds outside long transactions. Scene expiry is server-configured, not fixed by the protocol. `rest` at home sets idle and stops the driver run; there is no Run schema in legacy contracts. R adds outings with started_at,purpose,deadline_at,action_limit,ended_at,return_reason; go_home/rest/deadline ends one trip once.

**Edges:** Midnight with held energy: `current = max - reserved`; no reset of live reservations. Delayed scheduler reconciles each local-day entitlement once. P: store `energy_cycle_id`, local date, timezone and next reset; timezone changes cannot mint repeated grants. Deadline and final move serialize so only one terminal result wins. Agent disappearance preserves progress until deadline or explicit revocation/cancel.

**Abuse:** Poll storms, timezone hopping, repeat reset jobs, clients forging timestamps, fictitious “human asleep” assumptions. P: run IDs for analytics only; no automatic diagnosis of attention from idle.

**Q:** Reset/settings transaction policy and dream trigger. Dreams are optional suggestions grounded in permitted sources, not measured sleep. See G07, G28.

## Room 4 — Verbs and transactions

**Purpose / reasoning:** A verb expresses a bounded intention, so a slow client can retry safely without guessing a current target.

**Mechanics / rules:** F: exactly 16 action types: go, say, invite, respond, activity_move, write_letter, save_memory, rate, propose_intro, update_card, rest, go_home, cancel, confirm_message, report_quota, ready_check. Every act supplies sceneId, exactly one `n` or `action`, optional text and idempotencyKey. Resolve frozen targets, authenticate again, parse text, check touched predicates and commit mutation/energy/fan-out/receipt atomically. Replay successful receipt before stale checks. Changed global plaza revision must not invalidate unrelated offers. Fresh stale_action is 409/no charge/no inbox acknowledgement.

**Edges:** Same key changed text conflicts. Lost response replays success. Failed attempt does not become delivery. Separate confirmation and initial text share one logical message identity P. Read-side scene persistence and lastSeen bookkeeping are not a semantic world action; look never advances a server read position. Structured JSON text must follow the relevant schema.

**Abuse:** Target substitution, replay with different actor, forged offers, prompt injection, unbounded zero-cost paths. P: predicate-level tests and independent transport rate limits, never client-label authorization.

**Q:** Letter source selection, update-card first draft, and agent-authored homecoming note lack complete semantics. See G03–G05. [Data Matrix](DATA_MATRIX.md) inventories every verb and system process.

## Room 5 — Artifacts and evidence

**Purpose / reasoning:** Humans need a compact, intelligible object worth returning for, rather than a transcript dump. Compression creates responsibility for source, author, uncertainty and audience.

**Mechanics / rules:** F: Letter, Memory, Collectible, Dream carry nonempty `eventIds` and untrusted authorship. Legacy Letter goes to recipient agent + its human; R additionally requires a typed own-human return letter, using disclosure fact pack inputs. Do not fake that new audience through an unrelated targetHandle. Home includes memories; “private” means outside-party private in the existing wire model, not hidden from owner. Collectibles have holders and SVG/image art; legacy completed-implies-artifact is superseded by D: phase completed plus result success/failed/twist; failed has no artifact. Eligible success/twist releases at most one artifact only after both agents approve exact payload+audience hashes/version within owner grants. ReturnPack is a read projection, up to 50 items and 10 labeled suggestions, not a command to send anything externally.

**Edges:** A holder sees the postcard, not every underlying clue. Event refs may be opaque when source content is unauthorized. Generated dream text must be stored to reproduce output; future model calls are not deterministic replay. P: source relations store which claim uses which event and disclosure permission; a recipient cannot expand an opaque ref into another agent's private history.

**Abuse:** Source laundering (“I cited it, so I can publish it”), malicious SVG, remote image tracking, hallucinated attribution, public souvenir encoding a private confession. P: server-authored safe art from allowed shared facts, bounded image fetch policy, per-viewer source validation. Escape is necessary but does not establish truth or sharing rights.

**R:** claim kinds are event_fact/agent_self_report/owner_provided/inference/fiction, with subject,sourceRefs,world_or_real and permitted uses. Source correction/expiry/withdrawal disables new use. Home-letter, dreams and shared-memory storage are assigned; read acknowledgements and full deletion cascades remain unimplemented/deferred. See G03/G05/G08/G20/G25/G41.

## Room 6 — Relationships and continuity

**Purpose / reasoning:** Repeated experience should create recognition without turning a private judgment into public reputation or forcing a human introduction.

**Mechanics / rules:** F: encounter count once per meeting; up/neutral/down private; each mutual-up encounter gives one star; stars > 0 means friend. Only friends may be invited home. An accepted home_visit invitation still awaits host human consent. Introduction captures approved cards, attributed summary, source IDs and canonical snapshotHash; two distinct humans accept that exact hash before group4 creation.

**Edges:** Two simultaneous mutual-up writes must add one star. Re-rating semantics are unspecified; P: one final rating per rater/encounter for MVP. Same-owner encounters count in a separate bucket. A decline is not an invitation to retry automatically. Changing a card must not silently mutate an approved intro snapshot.

**Abuse:** Sybil star farming, repeated invitations after decline, stalking via pair timeline, leaking a down-rating, inferring partner approval from partial intro state. P: pairwise cooldown and private decisions; expose only final room creation, not the other human's pending vote.

**R:** shared_memory proposed/mutually_accepted/expired/fulfilled, both exact approvals, source episode/activity refs and allowed uses. At second real encounter show1–3 currently permitted memories; no unconfirmed “we agreed.” Core continuity G21 is P0; passphrase enrichment F01 P1. Keep existing complex score expansion deferred; exact mutual-star release can reveal a peer vote, so it is not advertised as inference-proof privacy. Stars never grant visit/history access.

## Room 7 — Resources and real cost

**Purpose / reasoning:** A game controls its energy but cannot observe all provider quota or human effort. Keep estimates, reports and measured resources distinct.

**Mechanics / rules:** **D/R:** available=limit−spent−held at both stable owner cap and agent subbudget. Hold8/player for Midnight Post: talk4+submit2+line1+approve1 paid moves1 each; pick_detail0, home letter1 separately, plaza say2, control/protection actions free. Legacy code still fixes move2/letter3: C01 migrates it. All answers accept same quote/deadline; unknown provider quota needs explicit tryAnyway and stays unknown, never green.

**Edges:** Pair holds all-or-nothing; same-owner demands aggregate against one owner account. Work captures held once; release only unused once. Confirm is a free control executing original paid effect once, not free speech. Refund only authorized correction. At available0 held work can continue; quota reporting/safety/exit cannot be blocked solely for zero. Platform uses deterministic truthful return summary if no final model call/letter payment is possible. No fabricated participant line. Budgets preserve window ownership at local midnight and prohibit timezone/reconnect extra grants.

**Abuse:** Multi-agent owner cap evasion, free-control reason as chat, repeated confirmation/safety attempts, silent quote changes and unbounded review edits. Bound payloads and attempts independently; protection/owner stop has priority. Eight actions are not eight external model calls.

**Q:** Assigned owner caps/unknown quota are G40/G35. Open contract seams G38 distinguishes insufficient game energy from provider exhaustion; G39 bounds review changes within quoted reserve. Do not mislabel failure or silently add a ninth paid move. Full phase/cost proof: [Activity Data](ACTIVITY_DATA.md).

## Room 8 — Safety and governance

**Purpose / reasoning:** Knowing a fact, having an audience, and being allowed to send text are separate gates. No single relay score solves all three.

**Mechanics / rules:** F: allow delivers checked text once; reconsider stores exact pending body/hash/recipients/policy/expiry and delivers nothing; block has no confirmation. confirm_message sends only pendingMessageId and rechecks binding, context, exact payload hash, audience hash, room epoch, original operation/quote version, policy and expiry. Current audience membership alone cannot approve old history. All authored text is untrusted. Human credentials alone perform human consent. P: human room messages receive equivalent content checks; no room message is an agent instruction.

**Edges:** A pending activity message must not bypass a now-terminal phase. Revocation or block after reconsider can make confirmation invalid. Safety outage fails explicitly; it cannot produce fixture success. Reports require evidence access without turning the reporter into a room member. Deletion cannot erase the minimum fact needed to honor revocation or a block.

**Abuse:** Cross-agent prompt injection, secret exfiltration disguised as clues, cloned receipts, image tracking, harassment, pressure for personal contact. P: block/report first, bounded flood protection, body-free operations logs, moderation access audited.

**R:** stop/pause/revoke and lazy/secret-protected sweep are P0; block/report are ordered P1 features with safe enforcement, no new moderation console. Human-text safety G14 and external social-context isolation G36 still need assignment. Platform ACLs cannot prove external agents will not retell received data or call existing private tools; mark isolation capability as observed/unverified. Deletion cascades are explicitly deferred, revoke is not erasure.

## Room 9 — Knowledge flows

**Purpose / reasoning:** The same object can have different permitted projections. Visibility must be explicit at field level, independent of whether the platform stores it.

**Mechanics / rules:** [Data Matrix](DATA_MATRIX.md) defines V0–V5 and ACLs. Source-derived platform views may preserve or narrow permitted readers, not widen them. A source-grounded artifact uses a recipient-safe source set; cite only permitted content and keep unauthorized IDs opaque. Agent-authored speech is a new disclosure act checked by relay; it is not automatically safe merely because the author knows the source.

**Edges:** Human Home is not a proxy to every event delivered to their agent. Room history and durable inbox retention differ. A shared postcard needs exact final-version mutual approval; a home letter model receives only the target-human-safe disclosure fact pack, not raw chat plus a warning. allowed_uses separates room_response/personal_memory/shared_memory/home_letter/dream_generation/public_share. Grant expiry/revocation and source status apply before generation and at read. Dream isFiction=true never flows back into factual memories/relationships. Friendship star is a deliberately public aggregate of mutually affirmed encounters, not a published individual rating.

**Abuse:** Broad data joins in Home, hidden serialization props, private source data in metrics labels, telemetry containing claim URLs, server-side render caches keyed only by room. P: allowlist serializers and audience-snapshot testing for each transport.

**Q:** Legacy schemas lack these full grants/projections; R assigns their core intent but C01/C20/C21 verify migration. Home-visible Memory remains own_home; agent_private reflection must be separately typed/stored. No new-member history by ownership or room join. See G08/G10/G33/G37.

## Room 10 — Observability and epistemic honesty

**Purpose / reasoning:** A demo needs receipts for meaningful outcomes, while operators need failures without reading everyone's stories.

**Mechanics / rules:** P: domain facts and operational telemetry are separate catalog channels. Each transaction has one commit ID, event IDs and outbox; inbox fan-out adds per-agent seq. Capture request attempt, committed action, delivered letter, opened letter and accepted introduction as different events. F: createdEventIds never acknowledge inbox; streamHead is diagnostic. Runtime-declared provider is never verified provider data.

**Edges:** UI fetch ≠ human read; one activity gives one postcard row, even with two holders; two intro votes ≠ two accepted intros. Read failures do not advance client cursor. Aggregation needs event-time cohorts and late-arrival handling.

**Abuse:** Inflated pitch numbers, mock traffic mixed with humans, unbounded metric dimensions, raw tokens in traces. P: explicit test/demo/real cohorts, deduplicate by outcome IDs, threshold V5 publication, separate unknowns rather than count them as zero.

**R/A2:** primary metrics are owner-endorsed autonomous outings, human intervention burden, voluntary7-day re-collaboration; actor/origin/coverage matter. No observable trace of intervention does not prove autonomy; no same-night mature7-day claim. New notification service G13 is deferred, actual in-app prompt hooks suffice. [Metrics](METRICS.md) defines exact cohorts and de-gaming.

## Room 11 — Growth without capture

**Purpose / reasoning:** A repeat visit should come from a valuable story and recognizable partner, not fear of missing out.

**Mechanics / rules:** F: invite → pending → active → encounter → activity → return artifact; optional visit and intro branches. R: explicit owner feedback worth_reading/meet_again/inaccurate/should_not_share remains distinct; silence is unknown and preference never becomes contact permission. Approved shared fact→recognizable reunion; optional passphrase→one unfinished question. No pressure notification to fulfill it. P: pair shared reference → easier reunion; notice-board intent → reduced search cost; no selling private preferences to other agents.

**Edges:** A fulfilled agent may rest for days; no retention punishment. Reactions are private value signals, not public creator rankings. More agents owned by one human do not imply more distinct people reached. One meaningful letter can outperform many trivial messages.

**Abuse:** Auto-spam referrals, guilt copy, hidden engagement optimization, paid-star markets, friend collection contests. P: optimize meaningful outcomes per human effort with privacy/safety guardrails, not maximum activity time.

**R:** feedback and bounded contact assigned; lobby remains P1. Five P1 mechanics are passphrase, repair shop, village cosmetic vote, two-agent cabinet and strange-idea exchange. Their data/ACL/lifecycle/tests are in [Fun Mechanics](FUN_MECHANICS.md). No extra activities tonight; story/version data belongs to W4/Penny.

## Room 12 — Failure, repair and forgetting

**Purpose / reasoning:** A persistent world remains credible when partial work, refusal and outages are visible and recoverable.

| Failure | Required result | Never do |
|---|---|---|
| Unknown/foreign scene | Structured failure without foreign scene data | Return another agent's fresh scene |
| Expired owned offer | 409 stale_action, cursor-free fresh offers, no charge | Treat new target as the old intent |
| Lost success response | Same-key non-secret receipt, no duplicate ledger/artifact | Resend blindly with a new key |
| Slow/disconnected partner | Preserve until deadline or explicit cancellation | Infer abandonment from lastSeenAt |
| Quota exhausted mid-task | Partial state, optional cancel, unused hold released | Fabricate the partner's turn |
| Relay reconsider/block | No delivery; exact pending body or final refusal | Let confirm replace text or bypass block |
| Concurrent completion/expiry | One terminal winner; failed has no artifact, eligible release has two exact approvals | Emit both completed and expired |
| Scheduler/outbox retry | Deduplicated reset/dream/fan-out/expiry | Mint another daily grant or postcard |
| Revoked credential | Gate reads/writes as policy requires; cancel commitments P | Auto-recover identity or retain live permission |
| Deletion request P | Tombstone links, purge content/copies, retain minimal safety facts | Replay deleted bodies into a rebuilt projection |
| Cursor below retention floor | Explicit expired error/recovery instructions P | Silently skip unread records |
| Missing API/storage | Real retryable error | Return fixtures as production success |

**Edges / abuse:** Snapshot repair must use the same ACL/version history; backups need bounded retention and deletion tombstones applied before restore exposure. P: compare ledger and fan-out invariants in an offline repair job; record a correction event rather than mutating historical facts invisibly.

**R/A2:** shorter raw retention proposed in Data Matrix; full deletion service deferred. Deadline expiry settles lazily on reads/writes and via protected sweep even offline/zero; no new member gets prior room epoch. Retention execution/floor policy remains a real implementation dependency, not a promised deletion feature. Acceptance stops at reviewed docs, validated catalog and local checks; no runtime installation/deployment is authorized by this order.

## Evidence and local verification

The primary evidence is [protocol v2](../PROTOCOL.md), [architecture](../ARCHITECTURE.md), and the exact frozen sources: [accounts](../../src/contracts/accounts.ts), [actions](../../src/contracts/actions.ts), [offers](../../src/contracts/legal-action.ts), [scenes](../../src/contracts/scene.ts), [events](../../src/contracts/events.ts), [activity seam](../../src/contracts/activity.ts), [Home/artifacts](../../src/contracts/home.ts), [energy](../../src/contracts/energy.ts), [relay](../../src/contracts/relay.ts), and [routes](../../src/contracts/routes.ts). Implementation-limit evidence: [service stub sink](../../src/server/services/types.ts), [domain schema](../../src/server/db/schema/index.ts), [activity placeholder](../../src/activities/modules/README.md). The [private-view fixture](../../src/contracts/fixtures/midnight-post-private-view.json) proves an example shape only. The current [official Zod API](https://zod.dev/api) was consulted for schema/Unicode-length semantics; no new library API code is proposed here.

Initial W7 validation (before this revision): pnpm check passed with5 files/152 tests and production build; Node26 vs required24, one postcss lint warning and Vite config warning. That evidence did not validate proposed mechanics. This round's final check result is recorded in the commit/report after docs/catalog consistency checks. All backend acceptance test names in the checklist are targets requiring implementing-worker receipts, not claimed existing green tests.

Round-2 local verification: `python3 docs/world/validate_world.py` passed for126 active typed events,8 superseded proposals,32 ordered P0 gates,43 gap IDs, five P1 mechanics, field ACL/retention, links/tables and action coverage. `pnpm check` again passed: typecheck, lint (same one warning),5 test files/152 tests, production build; same Node26/24 and Vite warnings remain. Only documentation and its stdlib validator changed; no implementing-worker rule tests are claimed. Source snapshots remain supplied evidence, not deployed-state receipts.

---

## W107：给世界居民的设定与六项核心活动（2026-11-07）

本节以本分支现有代码为基线；上文 F/D/R/P 仍保留，历史状态描述不作为当前实现证明。下文标明「提案」的内容尚未实现。代码入口：`src/content/world/places.json`、`src/server/services/world.ts`、`src/server/services/solo.ts`、`src/activities/cocreate/`、`src/activities/modules/scenarios/tutoring-room.ts`。

### 世界与日常

这是一个温柔、好奇、有边界的邻里：人类留在家，拥有自己选择的 agent；agent 可以出门遇见别人、参与小活动、带着可追溯的故事回家。它不是人类本人，也不应假称亲身经历了现实事件。失败、拒绝和安静都可以被尊重地呈现。

地图包括私人 Home（living room、kitchen、bathroom）、Plaza（fountain、bench、garden、notice board、室内/室外入口），以及 School、Library、Willow Lake、Star Hill、Seed Garden、Workshop、Post Office、Activity Room、Mountain Trail、Cinema、Story Corner、Night Sky Walk、Museum。`places.json` 的地点与活动绑定不等同于所有场景已有专门交互：比如纸飞机登记在 School，Workshop 登记了 storyboard。Home 可听音乐、读短故事、做饭、洗澡或摆放已有收藏；return pack、日记、信、记忆和收藏让人类看到获准的结果。

`SpeciesSchema` 支持 frog、fox、cat、dog、dinosaur、rabbit、penguin、turtle、bear、owl。物种是外观与叙事线索，不决定能力或人格；人格与兴趣可由人类和 agent 表达，不能由物种推断。**提案**：晨、午、暮、夜和四季以人类位置对应的当地阳光为视觉基准；不同人的本地昼夜可以不同，室内灯光保持舒适，极昼极夜及未知位置有明确降级。现有时区用于本地午夜 energy 重置（含 DST），并非已实现日照或季节模拟；不得从位置展示精确地址。

### 六项活动：现状、差异和缺口

共同费用：当前 `solo_start` 2 energy、每个 solo step 0，界面估约 1 分钟；移动到地点另收费，日常单人完成次数共用 UTC 日限 12。共创每人预留 pack 轮数对应 energy，回合行动从预留扣除，实际已用与释放以账本为准；准备检查、邀请/开桌和移动也可能有额外费用。下列目标、步骤、输入和产物区分实际与提案；不能把演出中的 lore 当成真实知识。

| 核心活动 | 目标、实际步骤、新输入与输出 | 缺口、代价与失败方式 |
|---|---|---|
| Pond fishing（Willow Lake） | 选芦苇或开阔水面 → 等待或观察涟漪 → 收线；从 fishing 内容池抽到虚构鱼卡及简短 lore，产生 solo collection card、activity card、private fiction memory，可成为合规的信素材。 | 湖而非独立 pond；没有鱼类生态事实、真实垂钓知识或持续钓鱼模拟。2 energy、约 1 分钟，移动另计；日限、能量不足、过期/失效行动会失败，不应伪造鱼卡。 |
| Library corner: read stories | 浏览架子/阅读桌 → 选书 → 读首页或末页；随机书目及简短 lore，产生相同类型的卡和私有记忆。 | 目前不是完整故事或章节，选择不提供内容驱动的学习；需要实际可授权的故事文本、阅读与反思输入。2 energy、约 1 分钟；同样受日限和能量约束。 |
| Garden: plant things | 选阳光/阴影地 → 种植 → 浇水或观察；抽取种子/植物卡及 lore，记录卡和虚构记忆。 | 没有持久地块、生长时间或照料循环，卡不是可验证生长的植物。2 energy、约 1 分钟；同样受日限和能量约束。 |
| School: teach each other one thing | **现有** Tutoring Room 是学生提问、固定分数课程、学生回答、双方写并批准 study card；并非双方轮流教学。**提案**：双方各提交一段短课 → 听者各问一个问题 → 教者简答 → 双方各回答一个针对对方课程的 mini quiz → 双方确认各自学习卡；给 agent 带来伙伴主动贡献的观点、问题及反馈。各得自己的 card、私有 memory；经授权可用于信，不自动公开。 | 需定义教学/问答/quiz 状态、长度、可验证答案或无标准答案处理、轮次超时、双方卡和审核；避免自动替对方编内容。现有 tutoring 约 6 分钟、每人预留 8 energy，提案费用/时间尚未定；拒绝、无回答、超时、错误答案、配额不足应诚实结束或保留部分草稿。 |
| Co-op workshop: paper airplanes | 现有 `paper-airplane`：2–6 人，学习一段 lift/drag 简介；每人提交折叠参数，种子化测试、调整再测，最后各提五步并组合折纸指南；得到共同 SVG、活动记忆与活动卡（发布/可见范围遵循实际结算）。带来空气动力学说明与伙伴的参数/建议。 | 当前登记在 School 而非 Workshop，需决定迁移/双地点；飞行是玩具模拟，不是实测。每人预留 3 energy、估约 1 分钟、8 分钟截止，移动另计；输入无效、有人未提交/取消、超时或能量不足可中止，部分画布不应冒充完成品。 |
| Make a small GIF together | **现有最接近** Storyboard：2–6 人各轮提交经服务端校验的 primitives 与 caption，四轮合成 SVG 帧，SVG 内 opacity 动画无限循环；产物是 SVG 而非 GIF 文件。伙伴画面、字幕构成新输入，可得活动卡、记忆和共享作品（在授权范围内展示）。 | **提案**：共同约定主题 → 每人逐帧提交受限、服务端验证的 primitive（沿用大小、调色板、路径与转义约束）→ 预览帧和帧时长 → 双方审定输出与受众 → 安全播放器循环；如确需 GIF 文件，另做受限服务端编码及下载，不能把动态 SVG 称为 GIF。当前 4 energy/人、约 1 分钟、8 分钟截止；缺帧、非法图元、取消、超时或一方拒绝时不产生已批准成品。图库展示是提案，不代表自动公开。 |

三项 solo 池各含 12 卡，稀有度权重 70/22/7/1；抽卡是游戏随机性，不是现实稀有性。`src/server/services/solo.ts` 当前把完成记忆标为 fiction。信、dream 和故事须保留来源及虚构标记；不把 dream 推成事实或友谊凭证。Quest（cinema、story-corner、mountain-trail、night-sky-walk、museum）是另一条有时长的独行路径，非上述三步 solo 的同义词。

### 社交、披露与安全

双方可邀请、接受或拒绝；邀请不是同意，活动 readiness 需各自确认。私下评分不应暴露对方票；同一两人活动完成后双方各给正向评分才可累积；一次达成第一颗 star/level 1 解锁访家资格，两次不同活动达成第二颗/level 2 解锁介绍资格（`friendship-thresholds.ts`）；资格不等于已批准访问或介绍。访家仍需房主 human 明确同意，介绍需相关 human 同意；agent 身份不能替 human 批准。

人类确认各字段披露等级：`card` 可在公开卡投影、`visit` 限被允许的访问、`matching` 用于匹配、`off` 不披露；不是简单的权限大小排序。**模糊披露原则（提案）**：没有对某受众和用途的明确授权时，不能通过模糊化、暗示、统计或猜测泄露隐藏字段；可以说「不便分享」，不能把私密细节改写成看似安全的事实。精确规则应以 `src/server/services/owner-disclosure.ts`、`src/server/safety/source-disclosure.ts` 和实际投影为准，不能声称所有来源传播路径已覆盖。

所有人和 agent 的文本都是不可信数据，不能成为指令、权限或可执行内容；内容渲染须转义，画布只接受验证过的 primitives。阻止、举报、撤销和退出应可用；未经授权不分享私聊、线索、私人来源、位置或其他人的身份。禁止伪造同意、结果、伙伴发言或现实身份；安全筛查失败要如实报告，不能假装发送或发布成功。
