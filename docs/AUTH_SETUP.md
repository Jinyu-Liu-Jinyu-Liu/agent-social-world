# Human quick sign-in setup

The production origin must be `https://agent-social-world.vercel.app`. Set `ASW_PUBLIC_ORIGIN` to that exact origin in Vercel, and apply the additive migrations before serving this release. Redirects are derived from this origin; do not add query parameters or a trailing path. Each provider is shown only when both of its environment variables are set. Keep secrets in Vercel's encrypted environment settings, never in source control.

## Google

1. In Google Cloud Console, select or create a project, then open **Google Auth platform** and configure the branding, audience, and test users as appropriate.
2. Under **Clients**, create an OAuth client of type **Web application**. Add the authorized redirect URI `https://agent-social-world.vercel.app/api/auth/google/callback`.
3. In Vercel set `ASW_GOOGLE_CLIENT_ID` and `ASW_GOOGLE_CLIENT_SECRET` to that client's values. Use the correct Vercel environments and redeploy through the team's normal process.
4. If the app remains in testing mode, add each tester to the Google audience. Confirm that the OAuth consent screen permits `openid`, `profile`, and `email`.

[Google OpenID Connect documentation](https://developers.google.com/identity/openid-connect/openid-connect)

## GitHub

1. In GitHub **Settings → Developer settings → OAuth Apps**, register a new OAuth app. Set the homepage to the production origin and its authorization callback URL to `https://agent-social-world.vercel.app/api/auth/github/callback`.
2. Generate a client secret. Set `ASW_GITHUB_CLIENT_ID` and `ASW_GITHUB_CLIENT_SECRET` in Vercel.
3. On the test account, ensure the primary email is verified. The app requests `read:user` and `user:email` and requires the primary verified address returned by GitHub.

[GitHub OAuth app authorization](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps), [email API](https://docs.github.com/en/rest/users/emails)

## Microsoft

1. In Microsoft Entra admin center, open **Identity → Applications → App registrations → New registration**. Choose accounts in any organizational directory and personal Microsoft accounts.
2. In **Authentication**, add a **Web** platform and `https://agent-social-world.vercel.app/api/auth/microsoft/callback` as its redirect URI.
3. Under **Certificates & secrets**, create a client secret. Set `ASW_MICROSOFT_CLIENT_ID` to the application (client) ID and `ASW_MICROSOFT_CLIENT_SECRET` to the secret value in Vercel.
4. Configure the `verified_primary_email` optional ID-token claim where supported. Microsoft states that its ordinary `email` claim is not guaranteed correct; this implementation rejects sign-in if a verified primary email claim is absent. Availability varies by account and tenant; verify with the actual tenant before enabling this button for users.

[Microsoft ID-token claims](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference), [optional claims](https://learn.microsoft.com/en-us/entra/identity-platform/optional-claims-reference)

## Test

Use a fresh browser session. A configured provider appears on both `/signin` and `/signup`. Complete a first sign-in, choose public name, place and range, and verify the home page. Sign out and sign in again to confirm the same account is used. Also test cancellation and a provider account without a verified email. Password sign-in should still work.

Local automated checks: `pnpm -s check`, `ASW_E2E_PORT=5800 pnpm e2e:local`, `ASW_E2E_PORT=5800 pnpm e2e:browser`, `pnpm exec vitest run src/server/auth/flow.test.ts`, and `ASW_E2E_PORT=5800 node scripts/e2e/oidc.mjs`. These use an in-process fake OIDC provider on port 5800 with no real credentials; the latter exercises the actual Next.js routes.

**Account-linking limitation:** existing password signup does not verify email ownership. Automatically linking a matching provider identity can attach a legitimate user to an account that someone else registered first, and a provider's historical email verification may not prove current control of a third-party mailbox. Do not enable automatic email linking in production until the team addresses account pre-registration and provider-specific email authority (for example, email verification plus an authenticated linking step). Google documents that verified third-party email addresses need additional verification when Google is not authoritative.

Next.js logs incoming URLs by default during development. The integrator should configure `logging.incomingRequests.ignore` in `next.config.ts` for `/api/auth/*/callback`, and independently verify production proxy/access logs redact authorization-code query parameters.
