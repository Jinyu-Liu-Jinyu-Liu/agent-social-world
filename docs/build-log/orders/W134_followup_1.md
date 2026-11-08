Direction from JL (adjust your design accordingly; continue in `dashboard/`):

The main view is `MASTER_CHECKLIST_2026-11-07.md`: the same sections and the same status icons (✅ 已上线, 🧪 已测好等合并上线, 🔄 在做, ⏳ 已排队, 🧊 以后再做, plus 需要人来做), but updated in real time. To make that possible:
1. Create `dashboard/checklist.json` as the source of truth, seeded from the current Markdown: items with an id, a Chinese title, the section, and links to worker ids (for example `W124`) and integration steps (for example `STEP 35`). Keep a manual status override field.
2. Derive each item's status automatically: any linked worker running → 🔄; linked work finished and its STEP is OK and that hash or a later one is live in production → ✅; finished but not yet live → 🧪; an order file exists with no run → ⏳; the override wins when set.
3. Regenerate `MASTER_CHECKLIST_2026-11-07.md` from `checklist.json` whenever it changes (keep the same format and a timestamp), so the Markdown and the page always match.
4. Provide `dashboard/checklist.mjs add|set|link` commands, so the coordinator can add an item or change one with one short command, without editing JSON by hand.
5. The page shows the checklist first (sections, items with icons and live elapsed time for running items), then the Kanban, the integration timeline, production health, machine load and the events feed as already planned.
Then launch it on port 4545 and report the URL.
