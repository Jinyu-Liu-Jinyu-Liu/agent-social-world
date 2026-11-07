# Database decision record

## Decision now

中文：黑客松期间保留 Neon，赛后计划迁移至 Cloud SQL。

Keep Neon Postgres through the hackathon. The Neon database is on AWS us-east-1, the same region as Vercel `iad1`. Cloud SQL is the planned post-hackathon path, subject to the measurements and decisions below.

## Evidence

中文：迁移兼容性已有独立开发库验证，预览环境目前使用独立 Neon 分支。

[Ruize's proposal](PROPOSAL_cloudsql_ruize.md) reports that all 13 migrations were applied unchanged to an isolated Cloud SQL development database. Against a PGlite replay, it reports 64 tables, 366 columns, 477 constraints, 79 indexes, 3 functions and 16 triggers, with matching migration hashes and timestamps. This verifies the reported schema comparison, not application behavior on Cloud SQL.

Neon's Vercel integration gives each preview deployment its own branch. The 2026-11-07 verification distinguished production endpoint `ep-green-truth-…` from staging `ep-dawn-bird-…`; revisit this observation when environments change.

## Why not today

中文：现在迁移会引入延迟、配置、数据切换和预览隔离风险。

- Cross-provider latency: Vercel on AWS us-east-1 to Cloud SQL us-east1 may add roughly 10 ms per query. At an estimated 25–50 queries per request, that could mean hundreds of milliseconds per action. These are estimates, not measurements; query concurrency and connection behavior may change the result.
- The Cloud SQL connector and Postgres driver require new dependencies and build/migration changes. Vercel also needs appropriately scoped credentials and secrets.
- A data cutover requires coordination and a write freeze, and preview isolation must be rebuilt with separate databases.
- Compare Enterprise Plus pricing with the $100 credit and actual usage; prefer Enterprise edition if it meets requirements. Cost is an estimate to verify, not a budget guarantee.

## Migration plan

中文：先测量延迟并确定部署方式，再分工实现、验证和切换。

1. Measure real query and action latency from a Vercel function to Cloud SQL first; alternatively evaluate moving hosting to Cloud Run alongside the database.
2. JL adds `pg`, `@google-cloud/cloud-sql-connector` and `@types/pg`; updates build-time migrations to use the connector and existing Drizzle migration records; configures Vercel connection settings and credentials, preferring short-lived federation where supported; and updates the runbooks, staging guidance and Neon-specific health check as needed.
3. After dependencies land, Ruize adds a feature-flagged Cloud SQL driver branch in `src/server/db/client.ts`, with a serverless-sized pool. Keep Neon and PGlite working through cutover; run `pnpm check` and Postgres tests.
4. The Google Cloud owner creates separate production and preview databases in an agreed team project, provisions a least-privilege app user, enables backups, point-in-time recovery and deletion protection, and decides on pooling.
5. Test application behavior, migrations, recovery and preview isolation. Plan a dump/restore cutover: freeze writes, take and restore a verified dump, validate data and application behavior, switch the driver flag, then resume writes. Agree on rollback before starting.

## Neon cost note

中文：Neon 预计使用免费计划，需在 Vercel 核实并关注预览分支额度。

Neon was created through the Vercel integration without a payment method, so a free plan is expected, not confirmed. Check the plan in Vercel → Storage/Integrations → Neon, and watch the branch limit as preview deployments create branches.

## Open questions

中文：负责人、项目、区域、切换日期及数据迁移方式仍待确定。

| Question | Owner | Status |
| --- | --- | --- |
| Who owns the production database and its operations? | JL / team | Open |
| Which Google Cloud project should own production? | Google Cloud owner / JL | Open |
| Which region and hosting arrangement meet latency needs? | JL / Ruize | Open; measure first |
| What is the cutover date and rollback window? | JL / team | Open |
| Which Neon data must migrate, and how will restore be validated? | Ruize / JL | Open |

## How to propose changes

中文：在 Ruize 的主题分支修改本文件并发起 PR。

Edit this file on a `feat/ruize-<topic>` branch and open a PR for review by JL. Record new evidence, estimates and unresolved decisions here.
