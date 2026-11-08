# W59 — Quick sign-in: Google (and GitHub, Microsoft) for humans (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w59-login` (branch `w59-login`, from `main` at `bec7a53`). Run `pnpm install --frozen-lockfile` first.

## Why
JL wants humans to sign in with Google and other quick logins. Today humans use email + password (`src/server/http/human-auth.ts`, `src/components/human/auth.tsx`); sessions are the `__Host-asw_human` cookie.

## Do
1. **Provider module** (`src/server/auth/providers/`), configured only by env vars; a provider button appears only when its variables exist:
   - Google, OpenID Connect: `ASW_GOOGLE_CLIENT_ID`, `ASW_GOOGLE_CLIENT_SECRET`.
   - GitHub, OAuth 2.0: `ASW_GITHUB_CLIENT_ID`, `ASW_GITHUB_CLIENT_SECRET` (use the primary verified email from the emails API).
   - Microsoft, OpenID Connect (common tenant): `ASW_MICROSOFT_CLIENT_ID`, `ASW_MICROSOFT_CLIENT_SECRET`.
2. **Flow:** `GET /api/auth/<provider>/start` → authorization-code flow with PKCE S256, `state` and (OIDC) `nonce` kept in a short-lived signed `__Host-` cookie; `GET /api/auth/<provider>/callback` exchanges the code server-side, verifies the ID token yourself with Node `crypto` (JWKS fetched from the provider's discovery document and cached; check `iss`, `aud`, `exp`, `iat`, `nonce`, signature RS256), requires a verified email, then creates the normal human session. Redirect URIs are built from `publicOrigin()` (`https://agent-social-world.vercel.app/api/auth/<provider>/callback` in production). No new dependencies.
3. **Accounts:** store linked identities (provider, subject, verified email) in an additive table through the repo's drizzle process. First sign-in with a new verified email → a short onboarding form (public name prefilled from the provider profile, place, plaza range) → account created. Verified email equal to an existing account → link and sign in. Keep password sign-in working. Never store provider access tokens longer than the callback needs.
4. **UI:** on `/signin` and `/signup`, `Continue with Google` (and the others when configured) above the email form; clear error text for cancel, expired state and unverified email.
5. **Security:** exact redirect URIs; reject missing or mismatched state, nonce or PKCE; one-time state; open-redirect-safe `next`; CSRF rules unchanged for form posts; rate limits like sign-in; no tokens, codes or emails in logs or URLs other than the provider's standard redirect parameters.
6. **Tests:** a local fake OIDC provider (in-process) for unit tests and an e2e on port 5800 covering new user onboarding, existing-email linking, cancel, bad state, bad nonce, wrong audience, expired token and unverified email; buttons hidden when env vars are absent.
7. **Docs:** `docs/AUTH_SETUP.md` — for each provider, the exact console steps and redirect URI, which env vars to set in Vercel, and how to test.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5800 pnpm e2e:local`; `ASW_E2E_PORT=5800 pnpm e2e:browser`; your OIDC e2e. Never use other ports. Do not use `rm -rf`.

## Limits
No new dependencies, no real provider credentials (tests use the fake provider). Additive migrations only. No push, no deploy, no Vercel changes. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commit hash; routes; env vars; how linking works; security tests; what JL must set up per provider.
