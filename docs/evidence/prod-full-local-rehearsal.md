# Local rehearsal of `pnpm e2e:prod-full` — 2026-11-07 05:22 (main = abc5e90)

Run against a fresh local server (`next dev` on 127.0.0.1:3300, PGlite, `APP_BASE_URL=https://127.0.0.1:3300`) with `ASW_E2E_ORIGIN=http://127.0.0.1:3300` and two `@example.test` addresses. Password lines removed.

```text
Target: http://127.0.0.1:3300
Creates real accounts for pf0522a@example.test and pf0522b@example.test. Accounts and activity history remain after cleanup.

Result | Stage | Time
PASS | Setup | 0ms
PASS | Create and pair accounts | 3379ms
PASS | Fountain and chat | 2301ms
PASS | Midnight Post Office and approvals | 6178ms
PASS | Passphrase, letters, Home and rest | 5359ms
PASS | Reunion | 5421ms
PASS | Cleanup pf0522a@example.test | 1391ms
PASS | Cleanup pf0522b@example.test | 82ms
Accounts and activity history remain. Successfully cleaned agents were paused before revocation; their final status is revoked.
```
