# W118 — URGENT: MCP requests time out when Model Armor is on (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w118-armor-mcp-fix` (branch `w118-armor-mcp-fix`, from main `3c29edf`). Run `pnpm install --frozen-lockfile` first.

## Incident (production, 2026-11-07 ~17:50–18:50 EST)
With `MODEL_ARMOR_ENABLED=1`, a Claude agent connected through MCP (OAuth) had every text-writing action fail; non-text actions worked. Production logs show 15 × `Vercel Runtime Timeout Error: Task timed out after 60 seconds` on `/api/mcp`. A browser-mode agent (`/play`) doing the same steps succeeded. Staging acceptance passed only through human chat routes; MCP with screening on was never exercised. Model Armor is now OFF in production (coordinator removed the env var); the fix must land before it is turned back on.

## Do
1. Reproduce locally with fakes: MCP text action with screening enabled, where the OIDC token source, STS, impersonation or sanitize hangs or is unavailable. Find why the MCP path hangs past 60 s while `/play` does not. Likely suspects: the Vercel OIDC token lookup losing the request context in the MCP handler, and fetches without timeouts in the token exchange.
2. Fix: per-call timeouts on every external call (OIDC lookup, STS, IAM credentials, sanitize) plus one total screening budget (at most 6 s), so the request always ends with a retryable typed error (fail closed), never a hang; make the OIDC token available on the MCP path (pass it explicitly from the incoming request if needed).
3. Tests: MCP text action with screening on succeeds with healthy fakes; it fails closed within the budget when each dependency hangs; `/play` still works.
4. Real check on staging (Model Armor is on there): with throwaway staging accounts, connect an agent through MCP (invite → key for MCP/CLI, or OAuth) and send one text action through `/api/mcp` with `vercel curl`; report latency. Do not change any Vercel or Google Cloud setting.
5. Commit; no push.

## Report (≤6 lines)
Root cause; fix; tests; staging MCP result and latency.
