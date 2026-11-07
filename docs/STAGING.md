# Staging

1. Integrate changes on an integration branch, then merge them into `staging` and push that branch. Vercel creates a Preview deployment. Use its stable branch URL, which points to the latest deployment of `staging`; wait for that deployment to finish.
2. Before testing, JL must check both settings:
   - **Database isolation:** configure Neon Preview Branching or a dedicated staging branch database, and ensure the `staging` Preview `DATABASE_URL` points to it, not production. Check `/api/health`: `env` should be `preview`, `publicOrigin` should match the branch URL, and `dbHost`, when present, should differ from production. The endpoint label alone does not prove isolation; verify the database configuration in Neon and Vercel. The field is omitted for unrecognized hosts.
   - **Deployment Protection:** review Vercel's Preview protection and grant the intended testers access. Authentication or password protection can block the automated smoke client; arrange suitable access before running it. Do not expose staging publicly without making that decision.
3. Test via the branch URL. Run `ASW_E2E_ORIGIN=https://<staging-url> pnpm e2e:prod-smoke` with the placeholder replaced. For tests that write data, confirm the staging database first. A Preview-specific `ASW_PUBLIC_ORIGIN`, if set, overrides the branch URL and must match the URL used by clients.
4. Once the tested integration is accepted, promote the tested changes to `main` through the team's normal review and release process. A Preview pass does not prove production is healthy.

Google sign-in will not work on staging unless JL adds the staging callback to the Google OAuth configuration and configures the required Preview environment variables. Wake-ups do not work without the signing key in Preview; configure it only if staging wake-ups are needed and authorized.

References: [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables), [Vercel deployment protection](https://vercel.com/docs/deployment-protection), [Neon endpoint pooling](https://neon.com/blog/postgres-support-case-recap).
