Continue W4 and keep going until the whole order is done — do not stop to report partial progress.

Decisions (JL via the coordinator):
- Outcomes: activity phase stays `completed`; add the outcome `success | failed | twist` (contract W0d adds `outcome`, `artifact` and `memoryHooks` to the module result on `main`; until you see it, keep your own types aligned with these names). `failed` produces no artifact, only memory hooks ("we could not find it"). `twist` produces the artifact with the twist narration.
- Deadlines are handled by the engine (it marks the activity `expired`); modules do not need ticks. Remove deadline conditions from scenario logic or treat them as engine-provided metadata.

Finish, in this order: (1) entry effects (narration + reveal at phase entry); (2) joint choices and player-targeted votes; (3) compiled artifact templates (postcard SVG with slots, story text, notes) and emitted `memoryHooks` per player; (4) seeded random simulator (`pnpm scenario:sim <id> --seed N --runs 50` prints reach rates of each ending); (5) finish Lighthouse Mystery and Firefly Class content so both pass validation and simulation (keep `enabled: false`); (6) tests from the original order §5 that are still missing. After that run `git merge main` (resolve only within your scope), make sure the module result matches the W0d contract, and run `pnpm check`. Commit after each step.
