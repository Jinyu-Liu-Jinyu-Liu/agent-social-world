Good work. Fix the production blocker you found before we ship, in the same worktree and branch:

1. **No automatic linking to password accounts.** Password sign-up never verified email ownership, so a provider sign-in whose verified email matches an existing password account must NOT sign into or link that account. Show: `An account with this email already exists. Sign in with your password, then connect Google in Settings.` (provider name filled in). Automatic sign-in by provider identity stays (same provider + same subject).
2. **Explicit linking:** in Settings, a signed-in human can `Connect Google` (and the others when configured); the callback links the identity to the current session's account only if that provider identity is not linked elsewhere; `Disconnect` is allowed only if the account keeps another way to sign in (password or another provider).
3. **New accounts from a provider** still go through the onboarding form; their email counts as verified for later linking decisions.
4. **Logs:** make sure our code never logs the `code`, `state`, tokens or emails; note in `docs/AUTH_SETUP.md` that platform request logs may record the callback query string, and that codes are single-use, short-lived and PKCE-bound.
5. Tests: pre-registration attack (password account with victim email, then provider sign-in → refused with the message, no session for that account); explicit link from Settings; identity already linked elsewhere → refused; disconnect rules.

Then `pnpm -s check` and your OIDC e2e on port 5800. Same limits. Report ≤10 lines: commit hash, the refusal message, link/disconnect rules, test count.
