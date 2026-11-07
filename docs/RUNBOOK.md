# Runbook

Use Node 24 and pnpm 11. Run `pnpm install`, copy `.env.example` to `.env.local` if needed, then `pnpm db:migrate` and `pnpm dev`. Open http://localhost:3000 and http://localhost:3000/api/health. Run `pnpm check` before a PR. Install a Playwright browser only when needed: `pnpm exec playwright install chromium`.

`DATABASE_URL` selects Neon Postgres; leave empty for local PGlite at `.data/pglite`. `APP_BASE_URL` and `AUTH_SECRET` are reserved for future work. Do not commit secrets. Drizzle Kit reads exported environment variables; export `DATABASE_URL` before running migration commands when using Neon.

Deployment placeholder: JL will configure a Vercel project and Neon database, set environment variables securely, run migrations against the intended database, and verify the preview and health endpoint. No deployment is configured by this scaffold.
