Round s61 (urgent: JL wants this live as fast as possible).

Start clean: abort any half-finished merge, then `git fetch origin && git reset --hard origin/main`.

Merge these two branch heads in order, resolving each conflict so both behaviors stay:
1. `264863c` from `w131-agent-phone-presence`: Web Push, owner alerts, offline inbox.
2. `96d8118` from `w166-state-log`: state log.

Migrations: main ends at `0033_common_tombstone`. W131 added `0031_tired_omega_red` and W166 added its own. Make them one forward-only sequence after 0033 (0034, 0035). Regenerate journal and snapshots. Prove a fresh install and a forward upgrade from 0033, once, at the end.

Coordinator decision for W166's open question: account deletion purges that account's state-log rows. Append-only applies to normal operation only. Leave the actor-attribution gap as it is and list it in your report.

Do not merge `w127-location-coarsen`.

Another push is landing now (rename to Alsewhere, plaza performance, Penny shop). Before you log the STEP, run `git fetch origin` and merge `origin/main` again. Any user-visible text you touch says Alsewhere, never Agent Social World or ASW.

Gate: `pnpm -s typecheck`, `pnpm -s lint`, `pnpm -s build`, focused tests for files with conflicts, plus the push-subscription, state-log and migration tests. Skip the full e2e.

Then append `STEP 61 OK <full hash> web-push+state-log` to `~/Downloads/asw-ops/.secretary/integration.log`. You are allowed to write that one file; the script pushes the hash.

Report in at most 5 lines.
