#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
printf '%s\n' 'Player verification is blocked: the post-player assertions are not implemented; no result is asserted.' >&2
node --test tests/e2e/integration-gaps.test.mjs
exit 1
