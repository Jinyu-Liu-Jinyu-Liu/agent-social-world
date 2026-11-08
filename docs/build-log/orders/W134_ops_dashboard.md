# W134 — A live project-management dashboard, reusable for future projects (Terra, high)

**Workdir:** `~/Downloads/asw-ops/dashboard/` (create files only here). Read-only access to the rest of `~/Downloads/asw-ops/`.

## Why (JL)
A real-time progress board for managing the project, built well enough to reuse long-term.

## Do
1. **A tiny local server** in Node, using only the standard library (no npm installs): `node dashboard/server.mjs --config dashboard/config.json`. The config holds paths and URLs, so other projects can reuse it. It serves one page and pushes updates over Server-Sent Events whenever the source files change (watch plus a 5 s poll fallback).
2. **Sources (all read-only):**
   - `runs/*/meta` and `runs/*/status`: each worker's name, model, effort, tier, start and end time, rc, elapsed;
   - the `last.md` first lines of finished runs;
   - `.secretary/events.log` and `.secretary/integration.log` (STEP n OK/FAIL with hashes);
   - `BOARD.md`, `MASTER_CHECKLIST_2026-11-07.md`, `CURRENT_STATE.md` (latest section);
   - `orders/` (queued orders with no run yet);
   - production health from `https://agent-social-world.vercel.app/api/health` (commit, dbOk, latest migration), every 60 s;
   - machine load (`sysctl vm.loadavg`) and memory pressure.
3. **Page (one HTML file, no external requests):**
   - top: production commit and health, machine load, counts of running, finished-today, failed and queued work;
   - a Kanban view: Queued → Running → Testing/Integrating → Live, cards showing worker name, model, elapsed, and a one-line summary;
   - the integration timeline: steps with hashes and whether each is live in production;
   - the checklist with progress percentages per section, plus an overall percentage (weights in the config);
   - a recent-events feed.
   Mobile friendly, light and dark, Chinese labels with English names, auto-updating without reload.
4. **Access:** bind to `127.0.0.1` by default; an option `--host 0.0.0.0` with a random token in the URL, for viewing over Tailscale from a phone. Document both in `dashboard/README.md`.
5. A `dashboard/launch.sh` that starts it detached on port 4545 (or the config's port) and prints the URL.
6. Test with the real files now and report the URL.

## Limits
Read-only on project files; no secrets displayed (do not show env values, tokens or connection strings); no network access except the production health URL. No changes to the repo.

## Report (≤5 lines)
URL; what it shows; how to reuse it for another project.
