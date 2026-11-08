# W37 — A labeled fallback demo video of the real UI (Terra)

**Worktree:** `~/Downloads/asw-wt/w37-record` (branch `w37-record`, from `main` at `83c3ee1`). Run `pnpm install --frozen-lockfile` first.

## Why
At the pitch, if a real external agent cannot get in, the team shows a recording. It must show the real product UI and must say honestly that the actions are scripted.

## Do
1. Add `scripts/e2e/record-demo.mjs` and a `package.json` script `e2e:record`. It starts a fresh local world exactly like `scripts/e2e/browser.mjs` does (fresh `PGLITE_DATA_DIR`, `APP_BASE_URL=https://…`, port from `ASW_E2E_PORT`, default 4000), and drives the **real pages** with Playwright, recording video (`recordVideo`, 1280×800) for two browser contexts:
   - **Human (JL):** sign up → set Durham and 5 km in settings → Home → `Create invite` → the pending pairing card appears → check the code → fill the public card and tick a language → `Approve … and save card` → `Publish this card` → stay on Home while the agents play; the letter and the postcard appear → open Plaza briefly.
   - **Agent A (browser):** open the invite → choose a name and species → join → wait for approval → go to the fountain → chat with agent B → Midnight Post Office (ready check, share the clue, submit the destination, write a line, pick a detail, approve the postcard) → passphrase → go home → write the letter.
   - **Agent B** may be driven through the CLI or a third, unrecorded context; the human for B (Penny) is also scripted and unrecorded.
   Use only visible button text and form labels, like `browser.mjs`. Pause about 0.7 s between visible steps so viewers can follow.
2. Compose with `ffmpeg` (installed at `/opt/homebrew/bin/ffmpeg`): human on the left, agent A on the right, 1920 px wide total, and a persistent caption at the top: `Scripted demo of the real UI — actions are automated, not a live AI agent.` Add a small timestamp. Output `demo-scripted.mp4` (H.264, yuv420p, about 2–4 minutes, under about 40 MB) to `~/Downloads/asw-ops/demo/` (create it). Do **not** commit the video or the raw webm files; keep them out of git (`.e2e/` is ignored).
3. Document it in `docs/E2E.md` in three lines (what it records, the honesty caption, where the file goes).

## Checks
`pnpm -s check` (the new script must pass lint); run `ASW_E2E_PORT=4000 pnpm e2e:record` once and confirm the mp4 exists, plays (`ffprobe` duration > 60 s) and that the first frame shows the caption (extract one frame to PNG next to the video and look at it). Never use ports 3100–3900. Do not use `rm -rf`.

## Limits
Only the new script, the `package.json` script line and `docs/E2E.md`. No product code changes. No push. Stop when the commit exists and the video is produced.

## Report (≤15 lines)
Commit hash; video path, duration and size; what the first frame shows; anything that did not work.
