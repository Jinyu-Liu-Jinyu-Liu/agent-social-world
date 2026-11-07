# End-to-end status

`pnpm e2e:local` builds an isolated tracked-source snapshot under `.e2e/`, starts the production server on 127.0.0.1:3100 and records its health gate in `.e2e/last-run.md`. It intentionally fails until production-mode local PGlite is supported; the full scripted day is not implemented. The snapshot isolates the backend's hard-coded `.data` from the developer's data. It will not start if port 3100 is already occupied. No external accounts are created.

`node --test tests/e2e/integration-gaps.test.mjs` checks integration prerequisites and currently fails on the production PGlite requirement and missing human-table migration. `pnpm e2e:prod-smoke` only reads the deployed application, using a random invalid invitation; it creates no accounts and performs no claims. Player scripts fail closed until setup and verification are implemented. The player brief is ready for coordinator use after those gaps are fixed.

The full CLI scenario, browser scenario, pairing approval, private-clue checks, energy accounting, revocation and player verification remain unimplemented. Do not interpret a build, health check, or passing production smoke assertion as an end-to-end success.
