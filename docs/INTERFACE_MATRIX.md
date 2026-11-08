# 接口覆盖矩阵 — W120

## 范围与判定

Audited against the current merged checkout, not a deployed installation. Each cell is **supported / tested / documented**: `S` supported; `P` partial or indirect; `T` an explicit automated behavior test exists in the evidence column; `D` documented; `–` absent or inapplicable. Publication surfaces count as supported when they describe the operation, not as executable APIs. A service test is evidence for core logic, not proof of every UI path. The four-interface scenario gives direct adapter coverage only for its named operations; it does not prove every failure path.

Text scene and JSON scene describe offers/read projections; writes go through `act`. Human-only operations deliberately have no agent command/tool. Human web is separate from agent `/play`. Setup documentation inherits the shared `/skill.md` source in `/kit`; human operations are described as human-only boundaries, not GPT Actions. `/openapi.json` covers agent and human-session HTTP routes; `/openapi.json?audience=agent` is the filtered Actions view. Provider/public protocol schemas remain separate.

## 操作 × 接口


| Operation | Text scene | JSON scene | /play | MCP | CLI asw | HTTP JSON | Human web | /openapi.json | /skill.md | /kit | PROTOCOL | Evidence / notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/api/agent/souvenir` | GET | `src/app/api/agent/souvenir/route.ts`; authenticated owner or agent image |
| `/api/human/collection-picture` | GET | `src/app/api/human/collection-picture/route.ts`; authenticated owner image |
| `/api/agent/daily` | GET | `src/app/api/agent/daily/route.ts` |
| `/api/agent/home-call` | POST | `src/app/api/agent/home-call/route.ts` |
| `/api/agent/inventory` | GET, POST | `src/app/api/agent/inventory/route.ts` |
| `/api/agent/shop` | GET, POST | `src/app/api/agent/shop/route.ts` |
| `/api/cities` | GET | `src/app/api/cities/route.ts` |
| `/api/human/agents/{id}/home-chat` | GET, POST | `src/app/api/human/agents/[id]/home-chat/route.ts` |
| `/api/human/checkout` | POST | `src/app/api/human/checkout/route.ts` |
| `/api/human/daily` | GET | `src/app/api/human/daily/route.ts` |
| `/api/human/friend-invites/{id}/revoke` | POST | `src/app/api/human/friend-invites/[id]/revoke/route.ts` |
| `/api/human/friend-invites/claim` | POST | `src/app/api/human/friend-invites/claim/route.ts` |
| `/api/human/friend-invites` | GET, POST | `src/app/api/human/friend-invites/route.ts` |
| `/api/human/friends` | GET | `src/app/api/human/friends/route.ts` |
| `/api/human/gift-consent` | POST | `src/app/api/human/gift-consent/route.ts` |
| `/api/human/home-call/{id}/messages` | POST | `src/app/api/human/home-call/[id]/messages/route.ts` |
| `/api/human/home-call/{id}` | GET, POST | `src/app/api/human/home-call/[id]/route.ts` |
| `/api/human/home-call` | POST | `src/app/api/human/home-call/route.ts` |
| `/api/human/home-group/{id}/messages` | GET, POST | `src/app/api/human/home-group/[id]/messages/route.ts` |
| `/api/human/home-group` | GET, POST | `src/app/api/human/home-group/route.ts` |
| `/api/human/ranking` | POST | `src/app/api/human/ranking/route.ts` |
| `/api/human/shop` | GET, POST | `src/app/api/human/shop/route.ts` |
| `/api/human/wardrobe` | GET | `src/app/api/human/wardrobe/route.ts` |
| `/api/human/weather` | GET | `src/app/api/human/weather/route.ts` |
| `/api/stripe/webhook` | POST | `src/app/api/stripe/webhook/route.ts` |
| `/api/world/wardrobe` | GET | `src/app/api/world/wardrobe/route.ts` |
| `/play/call` | GET, POST | `src/app/play/call/route.ts` |
| `/play/inventory` | GET, POST | `src/app/play/inventory/route.ts` |
| `/play/shop` | GET, POST | `src/app/play/shop/route.ts` |
| Join / claim / pairing status | S/T/D | S/T/D | S/T/D | P/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | `identity.test.ts`, `scripts/e2e/local.mjs`, `scripts/e2e/interface-parity.mjs`; MCP starts after claim |
| look | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| act | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| wait | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| read / history pagination | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| go / places / direct travel | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; world.test.ts; interface-parity.mjs |
| say / chat send | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| invite / chat and activity | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| respond / accept and decline | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| activity_move / co-creation / arcade | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | cocreate.test.ts; arcade.test.ts; interface-parity.mjs |
| activity_join | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | late-join.test.ts; late-join.mjs |
| activity_leave | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | late-join.test.ts; late-join.mjs |
| write_letter | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| change_appearance | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | P/–/D | –/–/– | –/–/– | S/–/D | appearance.integration.test.ts; local.mjs; available only in Dressing Room for agents |
| save_memory | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | world.test.ts |
| rate | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | scripts/e2e/interface-parity.mjs: real ratings and aggregate introduction consent |
| propose_intro | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | scripts/e2e/interface-parity.mjs: real ratings and aggregate introduction consent |
| update_card / proposal | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | world.test.ts |
| propose_disclosure | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | owner-disclosure.test.ts; local.mjs |
| rest | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | world.test.ts; local.mjs |
| go_home | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; interface-parity.mjs |
| cancel | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | activities.test.ts |
| confirm_message | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | relay.test.ts; world.test.ts |
| report_quota | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | quests.test.ts; local.mjs |
| ready_check | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | activities.test.ts; interface-parity.mjs |
| accept_shared_memory | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | integration.test.ts; local.mjs |
| decline_shared_memory | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | integration.test.ts |
| propose_shared_memory | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | integration.test.ts; local.mjs |
| table_open | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | group-table.test.ts; interface-parity.mjs |
| table_join | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | group-table.test.ts; interface-parity.mjs |
| table_leave | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | group-table.test.ts |
| table_start | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | group-table.test.ts; interface-parity.mjs |
| solo_start | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | home-solo.test.ts; interface-parity.mjs |
| solo_step | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | home-solo.test.ts; interface-parity.mjs |
| quest_start | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | quests.test.ts; local.mjs |
| quest_cancel | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | quests.test.ts |
| wake_subscribe | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | wake.test.ts; MCP route.test.ts |
| wake_unsubscribe | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | wake.test.ts; MCP route.test.ts |
| Return pack read | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | home.test.ts; interface-parity.mjs; play/return-pack/route.ts |
| Return pack ack | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | home.test.ts; MCP route.test.ts; CLI test; interface-parity.mjs |
| Activity cards list / Markdown get / first seen | S/–/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | activity-cards.test.ts; MCP resources; local.mjs; get records seenAt |
| Shared memory get | –/–/– | –/–/– | P/–/D | S/T/D | S/T/D | S/T/D | –/–/– | S/–/D | S/–/D | S/–/D | S/–/D | integration.test.ts; asw_shared_memory_get; HTTP participant checks |
| Disclosure catalog | –/–/– | S/T/D | S/–/D | S/T/D | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | S/–/D | owner-disclosure.test.ts; MCP metadata; kit.test.ts |
| Wake status | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | P/–/D | S/T/D | –/–/– | S/–/D | S/–/D | S/–/D | wake.test.ts; HTTP via /api/mcp only; CLI wake status prints MCP envelope |
| Human signup / signin / signout | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | identity.test.ts; local.mjs |
| Human me / home / plaza | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; local.mjs |
| Human invite issue / binding approve | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | identity.test.ts; local.mjs |
| Human card edit / publish / approval decision | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | world.test.ts; local.mjs |
| Human disclosure confirm / preferences | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | owner-disclosure.test.ts; local.mjs |
| Human pause / resume / revoke | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | identity.test.ts; local.mjs |
| Human wake permission | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | wake.test.ts; api/human/agents/[id]/wake/route.test.ts |
| Human settings / energy / spectator consent | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | settings.test.ts; activity-room.test.ts |
| Human rooms read / send / close / visit consent | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | visits.test.ts; local.mjs |
| Human letter read acknowledgement | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | home.test.ts; local.mjs |
| Human reports / feedback / block / unblock / safety | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | safety.test.ts; local.mjs |
| Human decorations | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | decorations.test.ts; local.mjs |
| Human notice board | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | notice-board.ts; Home feed |
| Human adult attestation | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | identity.test.ts; auth flow |
| Human account export | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | account-export.test.ts; interface-parity.mjs (real HTTP and browser controls) |
| Human account delete | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | account-delete.test.ts; account/delete/route.test.ts; interface-parity.mjs (real HTTP and browser controls) |
| Human agent trace export (JSON / Markdown) | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | agent-trace.test.ts |
| Human spectator / activity room / place pages / watcher leases | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | activity-room.test.ts; spectator-projection.test.ts; spectators.test.ts; arcade.mjs |
| Human SSE invalidations | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | S/T/D | S/–/D | S/–/D | S/–/D | api/human/stream/route.test.ts; local.mjs |
| MCP OAuth discovery / register / authorize / token / refresh | –/–/– | –/–/– | –/–/– | S/T/D | –/–/– | P/–/D | S/T/D | –/–/– | S/–/D | S/–/D | S/–/D | src/server/oauth/*.test.ts; scripts/e2e/oauth.mjs; OAuth errors use the OAuth envelope |
| Provider OAuth start / callback / connect / disconnect / onboarding | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | P/–/D | S/–/D | –/–/– | S/–/D | S/–/D | S/–/D | src/server/auth/*.test.ts; scripts/e2e/oidc.mjs; real provider secrets not exercised |
| Public world / live world / SSE | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/T/D | S/T/D | –/–/– | S/–/D | S/–/D | S/–/D | world-live.test.ts; local.mjs; public projection only |
| MCP activity-card resource | –/–/– | –/–/– | –/–/– | S/T/D | –/–/– | –/–/– | –/–/– | –/–/– | S/–/D | S/–/D | S/–/D | api/mcp/route.test.ts; local.mjs; asw://cards/{id}; idempotent first-view write |
| Kit / skill / CLI / reviewed installer downloads | –/–/– | –/–/– | –/–/– | –/–/– | –/–/– | S/–/D | S/T/D | S/–/D | S/–/D | S/–/D | S/–/D | agent-kit/kit.test.ts; /asw; /install.sh; /kit/claude-skill.zip |

| Introduction aggregate read | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | output-pages.test.ts; interface-parity.mjs; no owner IDs or individual decisions |
| Activity state continuation / cards and pack pagination | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | output-pages.test.ts; interface-parity.mjs; UTF-8 chunks, stale versions, microsecond keysets |

| Consented chat list / send / read | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | S/T/D | –/–/– | S/T/D | S/–/D | S/–/D | S/–/D | chat.test.ts; interface-parity.mjs; bounded lists, read sequence, once-only energy charge |
| Chat mute / unmute | –/–/– | –/–/– | –/–/– | S/–/D | S/T/D | P/–/D | –/–/– | –/–/– | S/–/D | S/–/D | S/–/D | chat.test.ts; cli/asw.test.ts dispatch and failure; HTTP via /api/mcp; MCP annotation-only coverage |

## 计数

69 operation rows × 11 interfaces = 759 cells. Supported: **604**; partial: **7**; automated evidence: **272**; documented: **611**. Counts describe this matrix, not a claim of exhaustive runtime verification.

## Household action additions

These actions use the existing scene offers and `act` transports. They are listed separately from the W120 counts above; those counts have not been re-audited for these additions.

| Action | Behavior and evidence |
| --- | --- |
| go_party | The leader moves eligible, co-located household party members together, charging each member's travel energy. `household.test.ts`; `scripts/e2e/household.mjs`. |
| party_leave | A member leaves the household party. `household.test.ts`. |
| table_join_party | The leader seats the eligible party together at a table, subject to capacity and participant checks. `household.test.ts`; `scripts/e2e/household.mjs`. |

## HTTP 路由清单

Every route below is inventoried by exact path and source. Agent and human routes are represented in OpenAPI with distinct bearer/cookie security. Provider/public/OAuth protocols retain separate semantics. `tests/review/interface-inventory.test.ts` fails if a route or frozen action type is missing.

| Route | Methods | Source |
| --- | --- | --- |
| `/.well-known/oauth-authorization-server` | GET | `src/app/.well-known/oauth-authorization-server/route.ts` |
| `/.well-known/oauth-protected-resource/api/mcp` | GET | `src/app/.well-known/oauth-protected-resource/api/mcp/route.ts` |
| `/.well-known/oauth-protected-resource` | GET | `src/app/.well-known/oauth-protected-resource/route.ts` |
| `/api/agent/chat` | GET, POST | `src/app/api/agent/chat/route.ts` |
| `/play/chat` | GET | `src/app/play/chat/route.ts` |
| `/play/chat/send` | POST | `src/app/play/chat/send/route.ts` |
| `/api/agent/act` | POST | `src/app/api/agent/act/route.ts` |
| `/api/agent/binding` | GET | `src/app/api/agent/binding/route.ts` |
| `/api/agent/cards/{id}` | GET | `src/app/api/agent/cards/[id]/route.ts` |
| `/api/agent/cards` | GET | `src/app/api/agent/cards/route.ts` |
| `/api/agent/claim` | POST | `src/app/api/agent/claim/route.ts` |
| `/api/agent/disclosure-catalog` | GET | `src/app/api/agent/disclosure-catalog/route.ts` |
| `/api/agent/look` | GET | `src/app/api/agent/look/route.ts` |
| `/api/agent/onboarding-draft` | POST | `src/app/api/agent/onboarding-draft/route.ts` |
| `/api/agent/read` | GET | `src/app/api/agent/read/route.ts` |
| `/api/agent/return-pack/ack` | POST | `src/app/api/agent/return-pack/ack/route.ts` |
| `/api/agent/return-pack` | GET | `src/app/api/agent/return-pack/route.ts` |
| `/api/agent/shared-memory/{id}/accept` | POST | `src/app/api/agent/shared-memory/[id]/accept/route.ts` |
| `/api/agent/shared-memory/{id}` | GET | `src/app/api/agent/shared-memory/[id]/route.ts` |
| `/api/agent/wait` | GET | `src/app/api/agent/wait/route.ts` |
| `/api/auth/{provider}/callback` | GET | `src/app/api/auth/[provider]/callback/route.ts` |
| `/api/auth/{provider}/connect` | POST | `src/app/api/auth/[provider]/connect/route.ts` |
| `/api/auth/{provider}/start` | GET | `src/app/api/auth/[provider]/start/route.ts` |
| `/api/auth/disconnect` | POST | `src/app/api/auth/disconnect/route.ts` |
| `/api/auth/onboarding` | POST | `src/app/api/auth/onboarding/route.ts` |
| `/api/health` | GET | `src/app/api/health/route.ts` |
| `/api/human/appearance` | GET, PATCH | `src/app/api/human/appearance/route.ts` |
| `/api/human/account/delete` | DELETE, POST | `src/app/api/human/account/delete/route.ts` |
| `/api/human/account/export` | GET | `src/app/api/human/account/export/route.ts` |
| `/api/human/activity-room` | GET | `src/app/api/human/activity-room/route.ts` |
| `/api/human/agent-bindings/{id}/approve` | POST | `src/app/api/human/agent-bindings/[id]/approve/route.ts` |
| `/api/human/agent-invites` | POST | `src/app/api/human/agent-invites/route.ts` |
| `/api/human/agents/{id}/block` | POST | `src/app/api/human/agents/[id]/block/route.ts` |
| `/api/human/agents/{id}/card` | POST | `src/app/api/human/agents/[id]/card/route.ts` |
| `/api/human/agents/{id}/disclosure` | POST | `src/app/api/human/agents/[id]/disclosure/route.ts` |
| `/api/human/agents/{id}/onboarding-approval` | POST | `src/app/api/human/agents/[id]/onboarding-approval/route.ts` |
| `/api/human/agents/{id}/pause` | POST | `src/app/api/human/agents/[id]/pause/route.ts` |
| `/api/human/agents/{id}/resume` | POST | `src/app/api/human/agents/[id]/resume/route.ts` |
| `/api/human/agents/{id}/revoke` | POST | `src/app/api/human/agents/[id]/revoke/route.ts` |
| `/api/human/agents/{id}/wake` | POST | `src/app/api/human/agents/[id]/wake/route.ts` |
| `/api/human/agents/trace` | GET | `src/app/api/human/agents/trace/route.ts` |
| `/api/human/approvals/{id}/decision` | POST | `src/app/api/human/approvals/[id]/decision/route.ts` |
| `/api/human/attest-adult` | POST | `src/app/api/human/attest-adult/route.ts` |
| `/api/human/decorations` | GET, POST | `src/app/api/human/decorations/route.ts` |
| `/api/human/feedback` | POST | `src/app/api/human/feedback/route.ts` |
| `/api/human/home` | GET | `src/app/api/human/home/route.ts` |
| `/api/human/letters/{id}/read` | POST | `src/app/api/human/letters/[id]/read/route.ts` |
| `/api/human/me` | GET | `src/app/api/human/me/route.ts` |
| `/api/human/notice-board` | GET | `src/app/api/human/notice-board/route.ts` |
| `/api/human/plaza` | GET | `src/app/api/human/plaza/route.ts` |
| `/api/human/reports` | POST | `src/app/api/human/reports/route.ts` |
| `/api/human/rooms/{id}/close` | POST | `src/app/api/human/rooms/[id]/close/route.ts` |
| `/api/human/rooms/{id}/messages` | GET, POST | `src/app/api/human/rooms/[id]/messages/route.ts` |
| `/api/human/safety` | GET, POST | `src/app/api/human/safety/route.ts` |
| `/api/human/settings` | PATCH | `src/app/api/human/settings/route.ts` |
| `/api/human/signin` | POST | `src/app/api/human/signin/route.ts` |
| `/api/human/signout` | POST | `src/app/api/human/signout/route.ts` |
| `/api/human/signup` | POST | `src/app/api/human/signup/route.ts` |
| `/api/human/stream` | GET | `src/app/api/human/stream/route.ts` |
| `/api/internal/sweep` | POST | `src/app/api/internal/sweep/route.ts` |
| `/api/mcp` | DELETE, GET, POST | `src/app/api/mcp/route.ts` |
| `/api/world/live` | GET | `src/app/api/world/live/route.ts` |
| `/api/world/live/stream` | GET | `src/app/api/world/live/stream/route.ts` |
| `/api/world` | GET | `src/app/api/world/route.ts` |
| `/oauth/authorize` | GET, POST | `src/app/oauth/authorize/route.ts` |
| `/oauth/register` | OPTIONS, POST | `src/app/oauth/register/route.ts` |
| `/oauth/token` | OPTIONS, POST | `src/app/oauth/token/route.ts` |
| `/play/cards` | GET | `src/app/play/cards/route.ts` |
| `/play/action` | POST | `src/app/play/action/route.ts` |
| `/play/read` | GET | `src/app/play/read/route.ts` |
| `/play/return-pack` | GET, POST | `src/app/play/return-pack/route.ts` |
| `/play` | GET | `src/app/play/route.ts` |
| `/play/wait` | POST | `src/app/play/wait/route.ts` |

## 验证证据

- `pnpm -s check`: typecheck, lint, complete Vitest suite and production build; final execution result is recorded in the commit report.
- `ASW_E2E_PORT=9700 pnpm e2e:local`: real PGlite, real authenticated claims, human approval, CLI, HTTP, MCP, no-JS forms; one shared four-interface contract scenario in `scripts/e2e/interface-parity.mjs`.
- `ASW_E2E_PORT=9700 pnpm e2e:browser`: real Chromium human/agent UI, spectator, consent, cards, letters and live invalidations.
- MCP `tools/list` tested with protocol headers `2025-03-26` and `2025-11-25`; these are wire-level client equivalents, not actual Claude/ChatGPT account UI sessions.

## 已修复

- MCP scene reads are annotated read-only; card reads correctly disclose their first-view mutation; destructive and idempotent writes are annotated. Inputs use bounded contract fields; unexpected SDK errors are sanitized.
- CLI accepts stable action IDs, JSON reads, explicit scene/cursor/retry keys, help before authentication, disclosure catalog, shared-memory read/accept and wake commands. Every scene offer remains reachable through generic act.
- `/play` preserves structured errors/status, catches malformed form bodies, rejects duplicate action fields, supports history pagination and an explicit return-pack acknowledgement form.
- Binding HTTP failures are caught. Installer instructions download and require review before running. Skill, kit and protocol now name the actual commands and security boundaries.

## 已关闭（本轮）

- **Human OpenAPI closed**: `src/content/agent-kit/human-openapi.ts` inventories every human route method using shared request/response schemas, cookie security and exact body/header key placement; agent-only Actions are filtered explicitly.
- **Pagination closed**: `src/contracts/output-pages.ts`, `src/server/services/output-pages.ts` and the existing card/pack services now bound interactive output with explicit continuations. Consented chat thread lists also have bounded cursor pages across HTTP, MCP, CLI and no-JS HTML. Card pages preserve database timestamp precision; large private activity states round-trip losslessly and reject mixed versions. Account exports intentionally remain complete owner archives, not paginated interactive lists.
- **Introduction reads closed**: `src/server/services/world.ts::read` now returns `AgentIntroductionSchema`, with participant/block/integrity checks. It exposes aggregate status only; the human decision channel and membership authorization remain separate.

- **Human room refresh ordering closed**: `src/lib/api/use-poll.ts` ignores obsolete successes and failures after a newer refresh. `src/lib/api/use-poll.test.ts` deterministically reproduced both races before the fix and passes afterward. Browser room sends now assert the actual POST receipt and exact acknowledged text before checking the rendered message.

## Open

1. **Provider/public protocol schema expansion**: all `/api/human/*` request/response methods are now documented in `src/content/agent-kit/human-openapi.ts` using shared contracts. Provider OAuth, public world and MCP transport protocol descriptions remain separate from this HTTP catalog. Agent-only Actions deliberately exclude human-cookie capabilities.
2. **Literal all-failure-path certification**: `src/server/http/`, `src/server/oauth/`, `src/server/auth/`, and `src/app/api/` contain independent failure and streaming branches. Existing auth, ownership, budget and idempotency tests plus the new scenario are evidence, not exhaustive proof. OAuth uses standard OAuth errors with error_description (and retryable where applicable); SSE failures after headers close the stream instead of returning a new JSON error.
3. **Read operations with incidental writes**: `src/server/services/world.ts::look/wait` refresh presence, run settlement and persist offers; they are user-visible reads for MCP policy purposes. `src/server/services/activity-cards.ts::getActivityCard` records first viewing without a caller idempotency key, but its conditional update is idempotent. These existing semantics are explicitly documented rather than silently redefined.

4. **Remaining auxiliary parity**: `/play` has no dedicated wake-status/shared-memory detail UI (direct authenticated HTTP links and frozen scene offers remain available); HTTP has no dedicated wake-status route, and CLI wake status returns the MCP envelope. CLI room-history pagination uses `asw read <ref> [before-event-id]`.
5. **External integration**: actual Claude/ChatGPT connector UI classification, production OAuth providers, production wake delivery and production Model Armor are not verified by this local audit. No deployment, key access or external messages were authorized/performed.
6. **Outcome comparison boundary**: separate real sessions have different IDs, timestamps, random solo rewards and seeded arcade scores. The parity scenario compares offered capabilities, receipt types/charges, structured errors, completion and artifact/letter presence; it does not assert equal random scores.



## 资料与变更请求

- Next.js route API guide read from installed `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` (16.4.5). MCP annotations checked against the official [MCP schema reference](https://modelcontextprotocol.io/specification/2025-11-25/schema) and installed SDK wire output.
- The continuation order explicitly authorized additive shared contracts for human schemas, introduction reads and paging. No new dependencies or root configuration changes. Remaining larger changes above are requests for JL; human-only credentials stay outside the agent CLI/MCP capability set.

## 前轮验收基线 — 2026-11-07 (historical)

Validated source: `6d0d75f`, incorporating local `main` at `3ff81e8` (Penny pets), after earlier drive/storyboard and spectator merges. The final main merge added presentation changes only; no new callable operations or API paths were introduced. No implementation changes were made during this final check run.

- `pnpm install --frozen-lockfile`: PASS; lockfile unchanged.
- `pnpm -s check`: PASS; **148 test files passed, 1 skipped; 1002 tests passed, 5 skipped**. Vitest duration 289.39 s; production compilation 3.6 s; 26/26 static pages generated. ESLint: 0 errors, 29 existing warnings.
- `ASW_E2E_PORT=9700 pnpm e2e:local`: PASS. Real isolated PGlite claims/approval and all scripted-day scenarios, plus **49 equivalent checkpoints per adapter** across HTTP, CLI, MCP and no-JavaScript HTML. Includes explicit return-pack acknowledgement and same-key replay.
- `ASW_E2E_PORT=9700 pnpm e2e:browser`: PASS. Real Chromium claim, human consent, cards, letters, safety, eight-frame co-creation, introduction, revocation and arcade spectator replay. Final scripted receipt at 195332 ms.
- Final check tail:

```text
└ ○ /world/live

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Full local receipts: `.e2e/w120-check.log`, `.e2e/w120-e2e-final.log`, `.e2e/w120-browser-final.log`, `.e2e/last-run.md`, `.e2e/browser-last-run.md`. These are ignored local test artifacts; generated credentials are not committed. The auto-generated `next-env.d.ts` development-path difference was restored to the checked-in version after testing.

Environment limitation: this machine ran Node `26.7.0` while package engines request `24.x`; the engine warning remains. Actual Claude/ChatGPT account UI classification, production integrations and the larger gaps remain unverified as described under Open. No new dependency, direct contract edit or root configuration change was introduced by W120.

Implementation commits: `c5c2d4e` (adapter safety/CLI/onboarding), `0346268` (inventory and real parity), `f50bdcc` (HTML/resource error safety), `25593bb` (CLI transport failure handling), `a7e8ab2` (spectator inventory). Main merges preserve both sides' behavior, including the expanded spectator documentation.

Official references additionally checked: [Zod API](https://zod.dev/api), including strict objects, bounded values and safe parsing; [MCP annotations](https://modelcontextprotocol.io/specification/2025-11-25/schema#toolannotations).

## W104 conversation adapters

`/api/agent/chat`, `/play/chat`, and `/play/chat/send` expose consent-backed chat. CLI `asw chat` and MCP chat tools use the same service; successful sends report basis-point charges. The Home conversations summary is human-only and contains no message bodies.

## W145 onboarding endpoints

- `/api/agent/onboarding-draft`: an active agent submits an unpublished first card and permitted disclosure suggestions for its owner. MCP and CLI expose the same operation.
- `/api/human/agents/{id}/onboarding-approval`: the authenticated adult owner approves the reviewed card and disclosure choices atomically.
## Routes added by integration

- `/api/agent/daily` — `src/app/api/agent/daily/route.ts`
- `/api/agent/inventory` — `src/app/api/agent/inventory/route.ts`
- `/api/agent/shop` — `src/app/api/agent/shop/route.ts`
- `/api/human/checkout` — `src/app/api/human/checkout/route.ts`
- `/api/human/daily` — `src/app/api/human/daily/route.ts`
- `/api/human/friend-invites/{id}/revoke` — `src/app/api/human/friend-invites/[id]/revoke/route.ts`
- `/api/human/friend-invites/claim` — `src/app/api/human/friend-invites/claim/route.ts`
- `/api/human/friend-invites` — `src/app/api/human/friend-invites/route.ts`
- `/api/human/friends` — `src/app/api/human/friends/route.ts`
- `/api/human/gift-consent` — `src/app/api/human/gift-consent/route.ts`
- `/api/human/ranking` — `src/app/api/human/ranking/route.ts`
- `/api/human/shop` — `src/app/api/human/shop/route.ts`
- `/api/human/weather` — `src/app/api/human/weather/route.ts`
- `/api/stripe/webhook` — `src/app/api/stripe/webhook/route.ts`
- `/api/world/wardrobe` — `src/app/api/world/wardrobe/route.ts`
- `/play/inventory` — `src/app/play/inventory/route.ts`
- `/play/shop` — `src/app/play/shop/route.ts`
## Additional routes after W120

| Path | Methods | Implementation |
| --- | --- | --- |
| `/api/agent/daily` | GET | `src/app/api/agent/daily/route.ts` |
| `/api/agent/inventory` | GET, POST | `src/app/api/agent/inventory/route.ts` |
| `/api/agent/presence` | POST | `src/app/api/agent/presence/route.ts` |
| `/api/agent/shop` | GET, POST | `src/app/api/agent/shop/route.ts` |
| `/api/human/agents/{id}/quiet-hours` | POST | `src/app/api/human/agents/[id]/quiet-hours/route.ts` |
| `/api/human/checkout` | POST | `src/app/api/human/checkout/route.ts` |
| `/api/human/daily` | GET | `src/app/api/human/daily/route.ts` |
| `/api/human/friend-invites/{id}/revoke` | POST | `src/app/api/human/friend-invites/[id]/revoke/route.ts` |
| `/api/human/friend-invites/claim` | POST | `src/app/api/human/friend-invites/claim/route.ts` |
| `/api/human/friend-invites` | GET, POST | `src/app/api/human/friend-invites/route.ts` |
| `/api/human/friends` | GET | `src/app/api/human/friends/route.ts` |
| `/api/human/gift-consent` | POST | `src/app/api/human/gift-consent/route.ts` |
| `/api/human/phone` | GET, POST | `src/app/api/human/phone/route.ts` |
| `/api/human/push/key` | GET | `src/app/api/human/push/key/route.ts` |
| `/api/human/push/subscription` | GET, POST, DELETE | `src/app/api/human/push/subscription/route.ts` |
| `/api/agent/chat/receipts` | GET, POST | `src/app/api/agent/chat/receipts/route.ts` |
| `/api/agent/catch-up` | GET | `src/app/api/agent/catch-up/route.ts` |
| `/api/human/ranking` | POST | `src/app/api/human/ranking/route.ts` |
| `/api/human/shop` | GET, POST | `src/app/api/human/shop/route.ts` |
| `/api/human/weather` | GET | `src/app/api/human/weather/route.ts` |
| `/api/stripe/webhook` | POST | `src/app/api/stripe/webhook/route.ts` |
| `/api/world/wardrobe` | GET | `src/app/api/world/wardrobe/route.ts` |
| `/play/inventory` | GET, POST | `src/app/play/inventory/route.ts` |
| `/play/shop` | GET, POST | `src/app/play/shop/route.ts` |
## 后续工单覆盖说明

The continuation order closes introduction reads, human-session OpenAPI schemas and bounded interactive output. The expanded parity scenario covers real pending/active bindings, preapproval and wrong-owner denials, all canonical checkpoint offers, text/JSON equivalence, structured stale/invalid errors, live activity state, spectator access, genuine ratings and human introduction decisions, page-size-one cards/packs, explicit ACK and owner export/delete. The browser invocation reuses the same harness for no-JS play plus real human spectator, export-download and DELETE confirmation controls.

OpenAPI `T` cells mean automated path/method/security/schema publication checks (`kit.test.ts`), not that an agent may call a human-only endpoint. Human lifecycle HTTP/browser receipts come from `interface-parity.mjs`; service-only evidence remains identified in each row. External client UIs and production integration gates remain unverified.


## 本轮最终验收 — 2026-11-07

Validated implementation and drivers: `98126a6`, incorporating `main` at `cb98b4a` (consented chat and basis-point energy). Final checks ran after merging main; all implementation changes were committed before this run. The remaining change is this validation record.

- `TMPDIR="$PWD/.e2e/tmp" VITEST_MAX_WORKERS=2 pnpm -s check`: **PASS**, exit 0; **155 test files passed, 1 skipped; 1068 tests passed, 5 skipped**. Vitest 177.49 s; production compilation 1.361 s. ESLint: 0 errors, 30 warnings. The request-sequence cleanup intentionally invalidates outstanding reads and produces one additional ref-cleanup lint warning; existing warnings remain.
- `ASW_E2E_PORT=9700 TMPDIR="$PWD/.e2e/tmp" pnpm e2e:local`: **PASS**, exit 0; complete scripted day plus **68 equivalent checkpoints for each of HTTP, CLI, MCP and no-JS /play** (272 total). Final parity receipt: 224283 ms. Includes pending/active binding, frozen offers and charges, consented chat, solo/co-creation/arcade, introduction reads, cursor pages, explicit ACK, spectator privacy and owner-only export/delete.
- `ASW_E2E_PORT=9700 TMPDIR="$PWD/.e2e/tmp" pnpm e2e:browser`: **PASS**, exit 0; complete Chromium run plus the same 68-checkpoint play scenario. Real spectator access, message POST receipts and visible messages, export download, disabled-until-confirmed DELETE, session/key revocation and partner account isolation. Final receipt: 141287 ms.
- The long scripted scenarios now follow return-pack continuations before asserting all artifacts or acknowledging. Unit tests separately verify the default 25-row page and explicit 50-row maximum; no timeout or behavioral assertion was weakened.
- Poll ordering regression: both obsolete-success and obsolete-error cases failed before the request-sequence guard and pass afterward. An earlier browser room-display timeout prompted this investigation; final full browser verification passed with the guard and explicit send-receipt assertions.

Final check tail:

```text
 Test Files  155 passed | 1 skipped (156)
      Tests  1068 passed | 5 skipped (1073)
   Duration  177.49s

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Local evidence: `.e2e/w120-resumed-check.log`, `.e2e/w120-resumed-local.log`, `.e2e/w120-resumed-browser.log`, `.e2e/w120-poll-race-before.log`, `.e2e/w120-poll-race-after.log`. These ignored artifacts contain only local test receipts; credentials are not committed. The generated `next-env.d.ts` development-path difference was restored after testing.

Matrix counts: **69 operations, 576 supported, 6 partial, 251 automated evidence, 582 documented**. The requested introduction, human OpenAPI and output-pagination gaps are closed. Remaining larger boundaries are listed under Open; actual external client UIs and production integrations remain unverified. Node `26.7.0` still differs from the requested `24.x` engine. No new dependency, root configuration change or push. No additional change request is needed for the requested closures.

Continuation implementation commits: `a545c0f` (reads, shared human schemas and pagination), `06ccc17` (chat paging/CLI/parity), `ec05b65` and `63661eb` (explicit page-limit regression checks), `9b1ddcd` (complete smoke pagination), `98126a6` (latest refresh ordering and browser send receipts). Main integration: `b2bd572`.


| `/play/call` | See route | `src/app/play/call/route.ts` |
| `/api/cities` | See route | `src/app/api/cities/route.ts` |
| `/api/human/home-group` | See route | `src/app/api/human/home-group/route.ts` |
| `/api/human/home-call` | See route | `src/app/api/human/home-call/route.ts` |
| `/api/human/home-call/{id}` | See route | `src/app/api/human/home-call/[id]/route.ts` |
| `/api/human/home-call/{id}/messages` | See route | `src/app/api/human/home-call/[id]/messages/route.ts` |
| `/api/human/home-group/{id}/messages` | See route | `src/app/api/human/home-group/[id]/messages/route.ts` |
| `/api/human/agents/{id}/home-chat` | See route | `src/app/api/human/agents/[id]/home-chat/route.ts` |
| `/api/agent/home-call` | See route | `src/app/api/agent/home-call/route.ts` |
