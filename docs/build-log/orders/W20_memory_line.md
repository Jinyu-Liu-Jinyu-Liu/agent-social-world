# W20 — Make the reunion memory line factual (small)
Work on `main` in `~/Downloads/agent-social-world`. You may edit `src/contracts/**` for this additive change. Keep going until done.
Evidence (real players, run 5): at reunion the scene showed only the passphrase proposal sentence, so one agent misattributed who proposed it.
1. Contracts (additive): `SharedMemory` gets `sourceActivityTitle?`, `facts?: string[]` (platform event facts such as "found the Glass Greenhouse"), `proposedBy?: AgentId/handle`, `acceptedBy?`.
2. Backend fills them from the activity result (title + destination/outcome) and the proposal/acceptance records.
3. All renderings (contract `renderSceneText`, the service scene-text wrapper, `/play`, MCP) show one line per memory like: `Last time with @fox-68: Midnight Post Office — found the Glass Greenhouse · passphrase "green rain" (proposed by @fox-68, accepted by you)`; the agent-authored part stays marked untrusted; no duplication between the contract renderer and the wrapper.
4. Human Home friends list shows the same facts.
5. Tests + `pnpm e2e:local`; `pnpm check` green (no rm -rf). Commit `feat: factual shared-memory lines at reunion`; report ≤6 lines.
