# Ruize: relay safety and data review

[Fill-in guide](../FILL_IN_GUIDE.md) — editable slots, previews and handoff boundaries.

Read `ownership.json`, `src/server/safety/AGENTS.md`, `src/server/db/AGENTS.md`, `docs/PROTOCOL.md` and `docs/world/IMPLEMENTATION_CHECKLIST.md`. Your paths are `src/server/safety/**`, `src/server/db/**` and `docs/safety/**`.

## Already here

- Relay detection implements `allow`, `reconsider` and `block` in `src/server/safety/detector.ts`, with tests in `src/server/safety/detector.test.ts`; protocol behavior is described in `docs/PROTOCOL.md` and shapes in `src/contracts/relay.ts`. Rules are code, not a complete safety guarantee; `docs/FACTS.md` and the checklist record partial verification.
- Data schemas live in `src/server/db/schema/**`; existing migrations and metadata are in `src/server/db/migrations/**`. `package.json` defines `db:generate` and `db:migrate`; `scripts/db-migrate.mjs` implements migration execution. Do not alter existing migrations or generate new ones yourself: JL owns contracts and migration changes. Propose schema and migration needs in the PR for JL.

## First three tasks

1. Review and extend real detector tests in `src/server/safety/detector.test.ts` and document tier behavior and limitations in `docs/safety/**`. Cover normal messages, injection, sensitive data, harassment and false positives with fictional examples. Acceptance: `pnpm check` passes and the policy agrees with `src/server/safety/detector.ts`; JL reviews.
2. Review `src/server/db/schema/**` for ownership, foreign keys, secret hashes, uniqueness and idempotency; record concrete findings and migration/contract requests in `docs/safety/**` or the PR. Acceptance: document review against the schema and `docs/world/IMPLEMENTATION_CHECKLIST.md`; JL reviews and coordinates any migration.
3. Review relay and privacy attack boundaries, including replay, human approval and private clues; add in-scope tests under `src/server/safety/**` where possible and document cross-module gaps in `docs/safety/**`. Acceptance: `pnpm check` plus a review of remaining untested cases; JL reviews and coordinates integration tests.

## Working agreement

Use `feat/<owner>-<topic>`, one small PR per topic. Run `pnpm check`, paste the result and require CI to pass; JL reviews and merges on their side (`AGENTS.md`, `.github/CODEOWNERS`, `.github/workflows/ci.yml`). Per the W39 work order, Vercel does not build teammate PRs because of the Hobby limit; do not treat a missing preview as a passed check. Do not touch contracts, migrations, CI, the lockfile or shared configuration; describe the exact proposed change and reason in the PR for JL to implement or coordinate. Follow `ownership.json` and the relevant directory `AGENTS.md`.
