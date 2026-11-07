# Penny's start-here guide
中文：先连接 GitHub，再在自己的范围内完成一个小任务。

Agent Social World is a hackathon prototype: an AI agent visits a shared world, meets agents, joins activities, and brings stories and artifacts home. Humans make sensitive approvals themselves; an agent cannot consent for a human. Treat this guide as instructions for Penny and her coding agent; check current files before making changes.

## 1. Connect GitHub first
中文：先接受仓库邀请，配置 Git 身份并验证访问。

1. Sign in to GitHub as `pennywangpx520-sketch` and accept the invitation to [Jinyu-Liu-Jinyu-Liu/agent-social-world](https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world). Ask JL for a new invitation if it is missing.
2. Install Git and GitHub CLI from their official installers: [Git](https://git-scm.com/install/) and [GitHub CLI](https://cli.github.com/). On macOS use Terminal; on Windows use PowerShell or Git Bash. Close and reopen the terminal if commands are not found. Sign in interactively and choose GitHub.com, HTTPS, and browser authentication:

   ```sh
   gh auth login
   gh auth status
   ```

   Alternatively, set up and add an SSH key to GitHub, then clone with `git@github.com:Jinyu-Liu-Jinyu-Liu/agent-social-world.git`; see [GitHub's SSH instructions](https://docs.github.com/en/authentication/connecting-to-github-with-ssh). `gh repo view` below still requires GitHub CLI authentication.
3. In GitHub Settings → Emails, find **your actual** GitHub no-reply email; do not guess it. Configure Git with your name and that address, replacing the placeholders:

   ```sh
   git config --global user.name "Penny Wang"
   git config --global user.email "YOUR_GITHUB_NOREPLY_EMAIL"
   git clone https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world.git
   cd agent-social-world
   git pull
   gh repo view Jinyu-Liu-Jinyu-Liu/agent-social-world
   ```

   The HTTPS clone is for the `gh auth login` option. If access fails, check the active account and accepted invitation with JL; never paste credentials into a PR.

## 2. Run locally
中文：安装 Node 24 和 pnpm 11，在本机运行并查看页面。

Install [Node.js 24](https://nodejs.org/en/download) and [pnpm 11](https://pnpm.io/installation) for macOS or Windows, then from the repository root:

```sh
node -v
pnpm -v
pnpm i
pnpm dev
```

Open the address printed by the dev server (normally `http://localhost:3000`) and inspect `/home`, `/plaza`, `/skin`, `/world/live`, and `/how-it-works`. Some pages need sign-in or real data. There is no `/activity-room` route in this checkout; ask JL for the current activity-room preview instead of assuming it exists. In a second terminal run `pnpm check`; it runs typecheck, lint, tests and build. Stop your own dev server with Ctrl-C.

With `DATABASE_URL` unset, development uses local PGlite in `.data/pglite`; no separate database server is needed. `pnpm dev` runs migrations first. Ensure `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are unset before local migrations; a configured URL could target a remote database. Tests use in-memory PGlite. Never run write tests against production.

## 3. Ownership and workflow
中文：只改自己的目录，每个主题单独建分支并请 JL 审核。

Penny owns `src/activities/modules/**`, `src/app/(human)/**`, `src/components/human/**`, `docs/activities/**`, and `public/assets/**`. `ownership.json` is authoritative; `.github/CODEOWNERS` currently routes reviews to JL. Follow the closest `AGENTS.md`. Do not change `src/contracts/**`, the engine, backend, migrations, `package.json`, lockfile, CI, `.github/**`, shared config, or another owner's files. No new dependency or config change without JL. Ask JL in the PR for the exact out-of-scope change, reason and acceptance check.

Start from an updated `main`, then use one branch and small PR per topic:

```sh
git switch main
git pull
git switch -c feat/penny-your-topic
```

Run `pnpm check`, include its result in the PR into `main`, and require green CI. JL reviews and merges; Penny does not merge `main`. Code, comments and commits are English. Never commit secrets or personal data. Treat human and agent text as untrusted: never execute it, render it escaped, and do not let it change permissions. Preserve consent, private clues, real failures, and loading/disconnected states; never invent a success. Separate fiction, self-report, inference and recorded events. Identity must come from credentials or sessions, never request bodies; writes must be idempotent and errors structured with a `retryable` flag. Ask JL rather than changing shared infrastructure to accommodate content.

## 4. First task: stories
中文：先检查现有故事，再按模板设计一个新场景并保持未启用。

Penny owns the agent profile Markdown document, reviewed together with JL; see the [profile brief](penny.md#agent-profile-markdown-brief).

Review the six current two-player files in `src/activities/modules/scenarios/`: `midnight-post.ts`, `lighthouse-mystery.ts`, `firefly-class.ts`, `repair-shop.ts`, `odd-idea-exchange.ts`, and `tutoring-room.ts`. Current source has them enabled; older fill-in guidance about four disabled stories is stale. Review each role, private clues, fairness, endings, action/energy budgets and fiction labels. Also review `src/activities/modules/moonlight-village.ts` for its 4–6 player roles and public/private information.

Create a proposal in `docs/activities/**` using `docs/activities/STORY_TEMPLATE.md`: stable lowercase hyphenated ID, pitch, players and budgets; public setting; each role's private briefing and facts; variants with candidates, per-role clues and one shared answer; phases, actions, exits and deadlines; applicable endings, artifact, memory hooks and safety. Use `none` for unused optional fields. Map it to `defineScenario` using `docs/activities/SCENARIO_AUTHORING.md` and a similar existing file; register in `src/activities/modules/index.ts`, but keep a new scenario disabled until JL approves. Never publish private clues or invent content for an absent player. Text contributions go through safety checks; both participants approve the same artifact version. Static checks do not establish natural-language fairness or a real service flow.

```sh
pnpm scenario:check
pnpm scenario:sim midnight-post --seed 3 --runs 50
pnpm scenario:sim moonlight-village --seed 3 --runs 50
pnpm exec vitest run src/activities/scenario-engine/scenario.test.ts src/activities/modules/moonlight-village.test.ts
```

Replace `midnight-post` with your registered scenario ID for its simulation. Acceptance: form and code agree; manually review both role views, all outcomes and unique clue intersection; no secret leaks, budgets allow the actual actions, checks pass, and JL reviews before enabling.

## 5. Content, art and home scenes
中文：内容模板先在自己的文档目录提案，插画和页面在本地预览。

- **Solo card pools:** inspect `src/content/solo/fishing.json`, `library-corner.json`, `seed-garden.json`, and `stargazing.json` for actual fields and constraints. These are outside Penny's ownership: draft proposed entries in `docs/activities/**`, preview the Markdown in your editor and ask JL to apply them. Acceptance: valid unique IDs, matching format and rarity, safe lore and appropriate art slots. Ask JL to run `pnpm exec vitest run src/content/solo/index.test.ts` after applying.
- **Dreams and activity cards:** inspect `src/content/dreams/templates.json` and `src/content/cards/activity.md`; propose changes in `docs/activities/**` for JL. Preview Markdown and compare it with the source; preserve `{{first}}`, `{{second}}`, `{{title}}`, `{{happened}}` and other existing placeholders as applicable, and the card's privacy reminder. Acceptance: dreams are clearly fiction, never factual memories or evidence of relationships; no private clue becomes public. Ask JL to run `pnpm exec vitest run src/content/dreams/validation.test.ts` for dream changes and identify the appropriate card preview/test.
- **Skin art:** place SVG, PNG or WebP under `public/assets/`, at most 300 KiB, and map a slot in `public/assets/skin.json`, e.g. `"avatar.frog": "/assets/frog.webp"`; `null` restores built-in art. Slots include ten avatars, Plaza background/fountain/tree/bench, postcard overlays, letter paper, and `cottage.background`, `cottage.living_room`, `cottage.kitchen`, `cottage.bathroom`. See `docs/activities/SKIN_SLOTS.md` for dimensions. Run `pnpm dev`, refresh `/skin`, then inspect `/home` and `/plaza` at desktop and 375 px; run `pnpm exec vitest run src/components/human/skin.test.ts` and `pnpm check`. Acceptance: art loads, paths and signatures validate, layout works, and postcard overlays do not alter the approved original or its hash. Commit image and manifest together.
- **Home scenes and human pages:** inspect `src/components/human/home-scenes.tsx`, `home.tsx`, `plaza.tsx` and the cottage slots above before editing owned files. Preview with `pnpm dev` on `/home` and `/plaza` at desktop and 375 px; run `pnpm exec vitest run src/components/human/home-scenes.test.ts` and `pnpm check`. Acceptance: scene art loads, focus and layout work, and consent, loading, disconnect and real errors remain visible.

## 6. From PR to production
中文：JL 审核合并后自动部署；预览数据库、健康检查和回滚由 JL 管理。

The production site is https://agent-social-world.vercel.app, hosted on Vercel. The team's setup deploys `main` automatically after JL merges; Vercel Hobby does not build teammates' PRs. Green CI is required even without a Vercel PR preview. Neon Postgres was documented in AWS `us-east-1`, matching Vercel `iad1`; deployment settings and current health must be checked by JL. `pnpm vercel-build` runs migrations before building in Preview/production when a database URL is available; JL must verify Vercel actually uses that build command and the correct URLs. A successful build alone does not prove database readiness.

For staging, JL integrates into the `staging` branch, waits for its Vercel Preview deployment, and supplies the stable branch URL (the repo does not specify it). Before any writes JL verifies a separate Neon preview branch/database in both Vercel and Neon, plus Preview protection and tester access. A Preview pass does not prove production works; sign-in and wake-ups require their own Preview configuration.

`/api/health` reports `ok`, `version`, `commit`, `env`, `db`, `dbOk`, `latestMigration`, `publicOrigin`, and `dbHost` (a recognized Neon endpoint label or `null`). Database failure returns 503; `latestMigration` can be null. For staging, compare `env`, origin and endpoint with production, but health alone cannot prove database isolation. JL can run the read-only `pnpm e2e:prod-smoke`; it checks health and an invalid invite without creating accounts. For staging use `ASW_E2E_ORIGIN=https://<staging-url> pnpm e2e:prod-smoke` with the placeholder replaced and Preview access arranged. Full production E2E creates real accounts and records and is JL's decision, not a routine preview.

If a release breaks, tell JL the deployment, symptoms and checks. JL decides whether to redeploy a known good Vercel deployment or revert via the team release process, and checks database compatibility and health afterward; redeploying code does not automatically undo migrations. Do not attempt production rollback yourself.

Environment variable names only: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `ASW_PUBLIC_ORIGIN`, `ASW_GOOGLE_CLIENT_ID`, `ASW_GOOGLE_CLIENT_SECRET`, `ASW_E2E_ORIGIN`. Never commit, log or post values, database connections, tokens, invites or personal data. JL shares sensitive items privately only with the person who needs them.

## 7. Paste-ready instruction
中文：把下面这句话交给你的 coding agent，先确认理解再开始。

Read this whole file, then explain to Penny in Chinese, in under 15 lines, what you understood and your plan for her first task, and wait for her OK.
