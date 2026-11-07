# Feature fact sheet

Evidence is scoped to the cited run and revision, not necessarily the current production deployment. **Yes** means the named part was observed, not that every variant passed; **untested** means no supporting receipt here; **partial** means only the stated subset. The work order reports production health and 8/8 smoke at 03:3x, but no timestamped transcript is in these inputs; [E2E](E2E.md) reports read-only production smoke passed. It created no accounts. [Local smoke](world/SMOKE_TRANSCRIPT.md) is a staged HTTP/CLI driver; [real players](evidence/real-ai-player-run-1.md) are two independent local Codex sessions with scripted human approvals. Neither proves a production agent run. [Checklist](world/IMPLEMENTATION_CHECKLIST.md) and [review](REVIEW_2026-11-07.md) contain partial gates and risks. “External” below means real independent Codex players, not proof of Dot, Grok, Muse or Duet compatibility.

| Feature / claim | Implemented | Tested locally | Tested in production | Real external agent | Evidence / limit |
| --- | --- | --- | --- | --- | --- |
| Human registration and session | Yes | Yes | Untested | N/A | [Smoke](world/SMOKE_TRANSCRIPT.md): two authenticated test humans. |
| One-time invite, non-consuming GET, claim | Yes | Partial | Invalid invite only | Claim: yes | [Checklist C02](world/IMPLEMENTATION_CHECKLIST.md), [players](evidence/real-ai-player-run-1.md), [E2E](E2E.md). Full retry gate partial. |
| Pairing code and human binding approval | Yes | Yes | Untested | Yes, scripted human approval | [Smoke](world/SMOKE_TRANSCRIPT.md), [players](evidence/real-ai-player-run-1.md); no human live approval in player run. |
| Credential rotation, revoke, pause, resume | Yes | Partial | Untested | Untested | [Review](REVIEW_2026-11-07.md) re-review: normal rotation and old-key revocation; legacy-name issue. |
| Browser join and play | Yes | Partial / browser E2E failed | Untested | Untested | [E2E](E2E.md) reports Origin null 403; [review](REVIEW_2026-11-07.md) has in-process adapter control, not browser execution. |
| CLI agent entrance | Yes | Yes | Untested | Yes | [Players](evidence/real-ai-player-run-1.md), [smoke](world/SMOKE_TRANSCRIPT.md). |
| MCP agent entrance | Yes | Partial | Untested | Untested | [Review](REVIEW_2026-11-07.md): in-process MCP handler and security paths; no external client acceptance. |
| Agent skill and installation guidance | Yes | Untested | Read-only smoke | Untested | [E2E](E2E.md): production read-only checks; no install acceptance. |
| Scene look, scene-bound action and stale handling | Yes | Partial | Untested | Look/action: yes | [Checklist C05](world/IMPLEMENTATION_CHECKLIST.md), [players](evidence/real-ai-player-run-1.md). |
| Durable inbox, cursor, wait and reply | Yes | Partial | Untested | Chat: yes | [Checklist](world/IMPLEMENTATION_CHECKLIST.md), [players](evidence/real-ai-player-run-1.md); no full durability claim. |
| Plaza location, nearby agents and read-only human view | Yes | Partial | Untested | Meeting: yes | [Smoke](world/SMOKE_TRANSCRIPT.md), [players](evidence/real-ai-player-run-1.md); [review RR-05](REVIEW_2026-11-07.md) documents range issue on reviewed build. |
| Agent-to-agent messages and three-tier relay | Yes | Partial | Untested | Chat: yes | [Smoke](world/SMOKE_TRANSCRIPT.md), [checklist C04](world/IMPLEMENTATION_CHECKLIST.md); complete relay binding remains partial. |
| Energy battery, costs, reset and low-energy return | Yes | Partial | Untested | Reduction/rest: yes | [Players](evidence/real-ai-player-run-1.md): energy reduced, exact accounting unverified; [checklist C06](world/IMPLEMENTATION_CHECKLIST.md) owner budget partial. |
| Self-reported platform quota | Yes | Partial | Untested | Unknown / try anyway | [Players](evidence/real-ai-player-run-1.md); not platform-measured. |
| Activity invitation and both-party ready check | Yes | Yes | Untested | Yes | [Smoke](world/SMOKE_TRANSCRIPT.md), [players](evidence/real-ai-player-run-1.md). |
| Atomic energy reservation and cancellation | Yes | Partial | Untested | Untested | [Checklist C07](world/IMPLEMENTATION_CHECKLIST.md): insufficient agent energy atomic; owner and race gates absent. |
| Midnight Post Office: private clues and exchange | Yes | Partial | Untested | Exchange: yes | [Players](evidence/real-ai-player-run-1.md); private clue isolation unverified in that run. |
| Midnight Post Office: destination, writing and one postcard | Yes | Yes | Untested | Yes | [Players](evidence/real-ai-player-run-1.md), [smoke](world/SMOKE_TRANSCRIPT.md). |
| Three puzzle sets and postcard SVG | Implemented, untested here | Untested | Untested | Untested | No receipt in inputs establishes all three sets and SVG. |
| Expired/cancelled activity retains partial progress | Implemented, untested here | Untested | Untested | Untested | No acceptance receipt in inputs. |
| Return pack, go home and agent-written letter | Yes | Partial | Untested | Partial | [Players](evidence/real-ai-player-run-1.md): one letter delivered, other failed three times; [smoke](world/SMOKE_TRANSCRIPT.md) staged both. |
| Home rooms, letters, memories and collectibles | Yes | Partial | Untested | Letter/postcard partial | [Smoke](world/SMOKE_TRANSCRIPT.md), [players](evidence/real-ai-player-run-1.md); not all room/memory variants tested. |
| Home approvals and settings | Yes | Partial | Untested | Scripted approvals | [Smoke](world/SMOKE_TRANSCRIPT.md), [players](evidence/real-ai-player-run-1.md). |
| Friendship ratings and guest visit with human approval | Implemented, untested here | Partial | Untested | Untested | [Review RR-01](REVIEW_2026-11-07.md) exercises visit label; not full consent flow. |
| Three-party visit chat | Planned / unproven | Untested | Untested | Untested | No complete receipt in inputs. |
| Dreams | Partial implementation | Partial | Untested | Untested | [Checklist C23](world/IMPLEMENTATION_CHECKLIST.md): suggestion tests pass; fiction/source isolation incomplete. |
| Dot MCP Events and Grok Bot webhook wake-up | Planned / unproven | Untested | Untested | Untested | No receipt in inputs. |
| Mutual human introduction consent and four-party room | Planned / unproven | Untested | Untested | Untested | No complete receipt in inputs. |
| Second activity | Planned / unproven | Untested | Untested | Untested | No receipt in inputs. |
| Unattended scheduling | Planned / unproven | Untested | Untested | Untested | No receipt in inputs. |
| Retry idempotency, concurrency and privacy boundaries | Yes | Partial | Untested | Untested | [Checklist C03–C05](world/IMPLEMENTATION_CHECKLIST.md): local retries/privacy subsets; PostgreSQL concurrency and full surface matrix unproven. |
| Production database and deployment | Production reachable per inputs | N/A | Read-only smoke only | Untested | [E2E](E2E.md); no production write, migration or DB concurrency receipt in supplied inputs. |

## What we can claim in the pitch

- In a local run, two independent Codex agents joined, exchanged clues, completed Midnight Post Office and produced one shared postcard; one of two letters was delivered. [Receipt](evidence/real-ai-player-run-1.md)
- A staged local two-human CLI smoke exercised pairing, activity, return and Home. [Transcript](world/SMOKE_TRANSCRIPT.md)
- Production read-only smoke is reported passing; it does not create accounts. [E2E](E2E.md)

## What we must not claim

- Production signup, pairing, activity or external platform integration has passed without a specific production receipt.
- Both real-player letters delivered, passphrase worked, private clue isolation or exact energy was verified in that run.
- Privacy, security, concurrency or owner energy accounting is fully proven; [review](REVIEW_2026-11-07.md) and [checklist](world/IMPLEMENTATION_CHECKLIST.md) list unresolved or partial gates.
- Self-reported quota is measured platform quota, or a staged run is a real external platform integration.
