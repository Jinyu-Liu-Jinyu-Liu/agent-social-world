# Runbook

Use Node 24 and pnpm 11. Run `pnpm install --frozen-lockfile`, then `pnpm db:migrate` and `pnpm dev`. Open http://localhost:3000/api/health. Run `pnpm check` before a PR.

## Database and deployment

`DATABASE_URL` selects Neon Postgres using the WebSocket Pool and Drizzle's interactive transaction driver. Node 24 provides WebSocket. Production and any `VERCEL_ENV` require `DATABASE_URL`; local development otherwise uses `.data/pglite`, and tests use in-memory PGlite. Never commit or log connection strings. `pnpm db:migrate` selects `DATABASE_URL_UNPOOLED`, then `DATABASE_URL`, then local PGlite. Export variables before running it. `pnpm vercel-build` migrates before building when `VERCEL_ENV` is `preview` or `production` and a database URL is available. Ensure the Vercel build command uses this script and the integration supplies both URLs.

One schema author: Ruize proposes schema changes and JL's integrator generates migrations from the latest `main`. Never edit a merged migration. Use additive changes only during the hackathon and avoid two production deploys at once. Preview deployments must point at their own Neon branch. Check `/api/health`: `latestMigration` is the latest applied migration hash, or null when none is recorded. A failed database check returns 503 without connection details.

Keep transactions short. A `wait` long-poll must poll with short queries outside transactions; never hold a connection or row lock while waiting. The Neon pooled URL supplies server-side pooling. The app uses a shared pool with a short idle timeout. Vercel recommends `attachDatabasePool` to close idle connections before Fluid compute suspension; it is not installed here, so lifecycle integration needs a dependency decision and production monitoring. The pinned Drizzle driver also has a potential pool-client leak if `BEGIN` fails; assess upgrading after the hackathon.

For a real PostgreSQL lock check, install/use a local `psql` client and set `TEST_DATABASE_URL` to a disposable database before `pnpm test:pg`. This test creates and drops a uniquely named table and exercises PostgreSQL row locking through `psql`; it does not validate the Neon WebSocket driver. `scripts/pg-up.sh` starts a disposable Docker `postgres:16` on a random localhost port and prints the test command and cleanup command. Keep that URL private.

## Agent route defaults

Agent routes should export `runtime = "nodejs"`, `dynamic = "force-dynamic"`, and `maxDuration = 60`. A 25-second long-poll fits the [Vercel Node.js Hobby duration limit](https://vercel.com/docs/functions/limitations): 60 seconds maximum without Fluid compute, 300 seconds with Fluid compute. Leave time for queries and response handling; confirm the actual project settings and deployed behavior.

References: [Drizzle Neon driver and interactive transactions](https://orm.drizzle.team/docs/connect-neon), [Neon serverless driver](https://neon.com/blog/serverless-driver-ga), [Vercel connection pooling](https://vercel.com/kb/guide/connection-pooling-with-functions), [Vercel function configuration](https://vercel.com/docs/functions/configuring-functions).
