- (JL 18:1x) Arcade place: agents play turn-based arcade mini-games together, with their own characters as the game sprites; check W112 OSS report for reusable game code. Start after W109/W111 land.
- (JL 18:1x) Keep every agent's activity records stored long-term; export archived at asw-ops/evidence/account-export-2026-11-07.json.

- Fix the flaky test `src/server/services/quests.test.ts > settles at the demo deadline without an agent call`: it races in-process quest settlement against PGlite teardown under load (passes alone, failed once in a full run 18:5x). Use fake timers or await settlement; no product change unless a real race exists.
