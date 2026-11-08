Your previous follow-up never started (the process died at launch), so nothing from it was done. Start now.

First: `git checkout -- next-env.d.ts`, then `git fetch origin && git merge origin/main` (the branch is 200+ commits behind; always use origin/main, not local main).

Your first pass was cut short by the flaky dev server. `git fetch origin && git merge origin/main`, then finish the coverage your report lists as unverified (live spectator and every other interaction; desktop and phone; zh and en), now including what just shipped: companion channel, Dressing Room, the illustrated map, personal-space layout, place previews, thought bubbles. Prefer a production build for the browser run (`next build` + `next start` on a free port). Fix blockers and majors with tests. Commit. Report ≤5 lines. Another worker is shipping your earlier commits from this worktree; wait until `runs/SHIP-w160-qa-human-ui-*/status` exists before you start changing files.

Also cover what shipped since then: the Alsewhere name everywhere a human reads, Penny shop and wardrobe, one-account offline inbox and Web Push opt-in, activity broadcast, souvenir pictures in letters.

All visible product text in English mode must be English. Do not run real network cuts. Commit on your branch and stop: do not push and do not write the integration log. The coordinator ships your branch. Report in at most 8 lines: what you tested, what you fixed with commit hashes, and what still fails.
