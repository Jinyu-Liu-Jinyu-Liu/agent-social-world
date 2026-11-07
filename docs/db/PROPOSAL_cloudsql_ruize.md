# Proposal for JL: move the app database from Neon to Google Cloud SQL

From: Ruize (database owner, `src/server/db/**`). Decisions and shared files are JL's: dependencies, scripts, Vercel settings and docs.

## 1. What is already verified

The existing migrations from main `28a0d5e` (0000–0012) were applied unchanged to an isolated Cloud SQL dev database (`asw_dev`, PostgreSQL 18.6, Enterprise Plus). The connection went through Cloud SQL Auth Proxy, with a separate runner and no repo changes.

- **Same schema as the reference.** Compared with a PGlite replay of the same files: 64 tables, 366 columns, 477 constraints, 79 indexes, 3 PL/pgSQL functions and 16 triggers, with 0 missing and 0 extra.
- **Migration records match.** All 13 `drizzle.__drizzle_migrations` rows have a matching hash and timestamp, and a rerun is a no-op.
- **Constraints and triggers work.** Fictional-data tests passed 12/12: unique, foreign key, check and not-null constraints, plus the `live_versions` trigger. The test data was cleaned up.

**Conclusion:** the schema and migrations are Cloud SQL–compatible as they are. The blockers are connectivity and tooling, not schema.

## 2. What blocks production use today

| Area | Current state (repo) | Problem on Cloud SQL |
|---|---|---|
| Runtime driver | `client.ts` always uses `@neondatabase/serverless` (Neon WebSocket protocol) | Cloud SQL speaks standard Postgres TCP, so the app cannot connect |
| Build-time migrations | `vercel-build.mjs` runs `pnpm db:migrate` → `drizzle-kit migrate`, which needs a URL and an installed driver | Only the Neon driver is installed, and Cloud SQL is not reachable by a plain URL from Vercel without opening the network |
| Network path | Vercel functions have no fixed outbound IP by default | Authorized networks would mean opening the database broadly, or paying for Vercel Static IPs (Pro: $100/month per project) |
| Pooling | `RUNBOOK.md` relies on Neon's pooled URL | A serverless connection pool needs a Cloud SQL equivalent |
| Preview isolation | `STAGING.md` requires a separate Neon branch per Preview | Needs a separate Cloud SQL database or instance for Preview |

## 3. Recommended approach (for JL to decide)

Use the **Cloud SQL Node.js Connector** (`@google-cloud/cloud-sql-connector`) with `pg`.

- It opens an encrypted, IAM-authorized connection without managing authorized networks or running a proxy.
- It authenticates with Application Default Credentials. The service account needs the Cloud SQL Client role, and the Cloud SQL Admin API must be enabled.

Alternatives:
- Public IP plus authorized networks and SSL, which needs Vercel Static IPs.
- Moving app hosting to Cloud Run next to the database. This is a larger change.

## 4. Proposed work split

**JL**
1. Add `pg` and `@google-cloud/cloud-sql-connector` (and `@types/pg`).
2. Change `scripts/db-migrate.mjs` / `vercel-build.mjs` so migrations run through the connector. This uses the same drizzle-orm migrator and the same `drizzle.__drizzle_migrations` table, so existing records stay valid.
3. Set the Vercel environment variables: instance connection name, database name and user, and credentials.
   - The database password must be a secret.
   - Prefer short-lived federated credentials over a long-lived service-account key file. Confirm what Vercel supports.
4. Update `RUNBOOK.md` and `STAGING.md`, plus the Neon-specific `/api/health` `dbHost` check if needed.

**Ruize (after the dependency lands)**
5. In `src/server/db/client.ts`, add a Cloud SQL branch using the connector and `pg`, with a pool sized for serverless.
   - Keep Neon and PGlite working until the cutover.
   - Run `pnpm check` and the PG tests.

**Google Cloud owner**
6. Create production and preview databases that are separate from personal dev databases. Ideally put them in a team-owned project, not a personal one.
7. Create a least-privilege app user instead of `postgres`.
8. Enable automated backups and point-in-time recovery, and turn on deletion protection.
9. Decide on pooling. Managed Connection Pooling exists for Enterprise Plus, but it has limits in transaction mode, and enabling it restarts the instance.

## 5. Open questions

- Which Google Cloud project and region should own production? The current dev instance is in us-east1.
- When does the Neon-to-Cloud SQL cutover happen? Is any existing Neon data migrated, or does production start empty?
- Keep Vercel hosting (connector approach), or move to Cloud Run?

## Not done yet

- No code changes have been made.
- `pnpm check` has not been run.
- No app or API tests have been run against Cloud SQL.
