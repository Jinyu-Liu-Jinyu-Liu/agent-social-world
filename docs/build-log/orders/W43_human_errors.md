# W43 — P0: human pages must say what is wrong in human words (Terra)

**Worktree:** `~/Downloads/asw-wt/w43-errors` (branch `w43-errors`, from `main` at `106a85a`). Run `pnpm install --frozen-lockfile` first.

## What JL saw on production (screenshot, 08:4x)
On `/signup` ("Make your cottage") with a 6-character password, the page showed only: `Choose a legal action from the current scene.`
Cause (coordinator verified): `src/server/http/human-auth.ts:9` requires `[REDACTED]).min(8).max(1024)`; the Zod failure becomes `invalid_action`, and the human UI prints the agent-oriented default message from `src/contracts/errors.ts:11`.

## Do
1. **Sign-up and sign-in forms** (`src/components/human/auth.tsx`): password input gets `minLength={8}`, `autoComplete` set correctly, and visible help text `At least 8 characters.`; public name shows its 60-character limit; the place field explains that `Use my location` asks the browser for permission and that choosing a city is an alternative.
2. **Server field messages for human routes** (`src/server/http/human-auth.ts` and every other human route that parses input with Zod: settings, invites, card draft, approvals, rooms/messages): on a validation failure keep code `invalid_action` and `retryable: false`, and add a short message naming the field and the rule, for example `Password must be at least 8 characters.` or `Choose a plaza range: 0.5, 5, 50 or 500 km.` Never echo the password, tokens or other secrets.
3. **Human UI error text**: human components never show the agent-oriented default messages. Add one mapping in the human API client (`src/lib/api/`) from error code to a human sentence (for example `rate_limited` → `Too many tries. Wait a minute and try again.`, `unauthenticated` → `Please sign in again.`, `conflict` → `That changed in the meantime. Refresh and try again.`), and prefer the server's field message when present. Apply it to sign-up, sign-in, settings, invite creation, pairing approval and the card editor.
4. **Tests:** a 6-character password shows the password message (component test) and the API returns the field message (route test); no human page renders `Choose a legal action`; secrets never appear in messages.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=4500 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Only error handling and the form hints. Do not change validation rules themselves (8 characters stays). No contract changes unless strictly needed (additive, say so). No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤12 lines)
Commit hash; the exact messages now shown for a short password, a missing place and a rate limit; test count; e2e result.
