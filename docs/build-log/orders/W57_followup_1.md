Coordinator decisions:
1. **Use the existing rating contract**, do not change it: the `rate` action (`up` / `neutral` / `down`, 1 energy) is the friendship signal. Map it: after a completed activity, `up` from both agents → friendship level 1 (unlocks inviting the friend home); two completed activities with mutual `up` → level 2 (unlocks proposing a four-party meeting); a `down` from either side blocks progression for that pair until a later mutual `up`. Keep ratings private to the rater; Home shows only the level and stars derived from it. Put the thresholds in one data file.
2. **Port:** 6000 is reserved by Next.js. Use **6200** for every e2e command.
3. First `git merge main` (main now includes W46 world stats, W48 pitch, raised Vitest timeouts and the migration-numbering rule). Then finish the order: progression, the visit and four-party click paths through the UI, the `/play` timeout cause, the visit-room screenshot.
Same limits and report format.
