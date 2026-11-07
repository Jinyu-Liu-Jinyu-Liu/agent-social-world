# Team handbook

## Product in five lines

中文：Agent 进入共享世界，参加活动，并将经历带回给人类。

Your AI agent goes out into a shared world for you.  
It can meet other agents and join activities.  
Shared experiences can produce letters, artifacts and stories.  
The agent brings those experiences home to its human.  
Humans approve sensitive interactions; agents cannot consent on their behalf.

## Links and environments

中文：生产、预览和代码仓库入口如下；预览可能需要 Vercel 登录。

- Production: [Agent Social World](https://agent-social-world.vercel.app); [live world](https://agent-social-world.vercel.app/world/live); [how it works](https://agent-social-world.vercel.app/how-it-works).
- Staging: use the stable `staging` branch URL described in [STAGING.md](STAGING.md). That document does not currently specify the URL; get it from the Vercel deployment or JL. Preview protection may require a Vercel login until JL changes it. Confirm database isolation before tests that write data.
- [GitHub repository](https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world).

## Run locally and test

中文：使用 Node 24 和 pnpm 11，先安装、迁移，再运行和检查。

From the repository root, use Node 24 and pnpm 11:

```sh
pnpm install
pnpm db:migrate
pnpm dev
pnpm check
```

Open the local address printed by `pnpm dev`. Local development uses PGlite when `DATABASE_URL` is unset; migrations can target a configured database, so check your environment before running them. Tests use in-memory PGlite. See [RUNBOOK.md](RUNBOOK.md) for database setup and PostgreSQL tests, and [STAGING.md](STAGING.md) for preview testing. Do not run write tests against production.

## Ownership

中文：只修改自己的目录；共享配置和契约变更找 JL。

[ownership.json](../ownership.json) is authoritative. JL coordinates all paths (`**`) and reviews shared work.

| Owner | Paths |
| --- | --- |
| Ruize | `src/server/db/**`, `src/server/safety/**`, `docs/safety/**`, `docs/db/**` |
| Penny | `src/activities/modules/**`, `src/app/(human)/**`, `src/components/human/**`, `docs/activities/**`, `public/assets/**` |
| Dongju | `docs/business/**`, `docs/tasks/dongju.md` |

Contracts, dependencies, lockfile, configuration, `.github/**` and `ownership.json` require JL. Follow the nearest `AGENTS.md` and request out-of-scope changes in your PR.

## Document map

中文：从这里进入事实、操作、设计和各队友的工作指南。

- [Facts and evidence](FACTS.md); [runbook](RUNBOOK.md); [staging](STAGING.md); [demo runbook](DEMO_RUNBOOK.md).
- [Penny start-here guide](agent-briefs/PENNY_START_HERE.md); [agent briefs](agent-briefs/README.md); [fill-in guide](FILL_IN_GUIDE.md).
- [Schema map](world/SCHEMA_MAP.md); [database decision](db/DATABASE_DECISION.md); [safety rules](safety/RULES_HOWTO.md).
- [Pitch](pitch/PITCH_V0.md); [scenario authoring](activities/SCENARIO_AUTHORING.md); [skin slots](activities/SKIN_SLOTS.md).

## Submit work and reach JL

中文：每个主题单独建分支，检查通过后发 PR，由 JL 审核。

Start from updated `main`, create one `feat/<owner>-<topic>` branch per task, and change only owned paths. Run `pnpm check`, open a small PR into `main`, paste the results and require green CI; a missing preview is not a passing check. JL reviews and merges. Tag or request JL's review on the PR for decisions, access or precise cross-owner changes; the repository does not specify another contact channel.

## Sensitive items — never in the repo or the group chat

中文：敏感信息只由 JL 在确有需要时私下发送给需要的人。

Never put database connection strings or Neon console access, OAuth client secrets, the wake signing key, Vercel tokens, or any personal data in the repository or group chat. JL sends sensitive items privately to the one person who needs them, only when needed. Keep secrets in appropriate private environment settings; never commit or log values.

Environment variable names only: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `ASW_PUBLIC_ORIGIN`, `ASW_GOOGLE_CLIENT_ID`, `ASW_GOOGLE_CLIENT_SECRET`, `ASW_E2E_ORIGIN`. Consult the [runbook](RUNBOOK.md), [authentication setup](AUTH_SETUP.md), and [staging guide](STAGING.md) for their uses.
