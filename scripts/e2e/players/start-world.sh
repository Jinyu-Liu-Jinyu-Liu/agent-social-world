#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
printf '%s\n' 'Player setup is blocked: the production server does not support local PGlite and automated pairing is not implemented.' >&2
printf '%s\n' 'Run pnpm e2e:local and node --test tests/e2e/integration-gaps.test.mjs for reproducible diagnostics.' >&2
exit 1
