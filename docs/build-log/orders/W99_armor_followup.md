# W99 — Review and merge Ruize's Model Armor cloud-MVP follow-up (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w99-armor-followup` (branch `w99-armor-followup`, from current main). Run `pnpm install --frozen-lockfile` first. Ruize's delivery is in `.handoff/` (untracked; do not commit that folder): `model-armor-cloud-mvp-followup.patch`, `CLOUD_MVP_DELIVERY_README.md`, `GOOGLE_CLOUD_MVP_STATUS.md`, `MODEL_ARMOR_DEPLOYMENT.md`, `AI_LAYER_HANDOFF_REVIEW_LATEST.md`, `google-cloud-mvp.env.example`.

## Do
1. Read the README and status docs. Apply the patch with `git apply --3way` onto current main, which already contains the Model Armor integration (W92, step 23). Keep main's integration as the base; take Ruize's tests, docs and fixes where they still apply; never copy credentials.
2. Keep `MODEL_ARMOR_ENABLED` off by default; nothing may call Google Cloud without it.
3. Update `.env.example` only with variable names and safe placeholders.
4. Checks: `pnpm -s check`; `ASW_E2E_PORT=7990 pnpm e2e:local`. Commit `chore(safety): merge Model Armor cloud MVP follow-up`. No push.

## Report (≤6 lines)
Commit hash; what was taken or skipped and why; test count.
