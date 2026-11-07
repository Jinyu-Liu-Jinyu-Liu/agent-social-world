#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
exec node scripts/e2e/players/verify.mjs
