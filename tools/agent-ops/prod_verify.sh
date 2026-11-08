#!/bin/bash
# Usage: prod_verify.sh <commit-prefix>  — wait until production health reports the commit, then run the prod smoke.
H=$1; URL=https://agent-social-world.vercel.app/api/health; end=$((SECONDS+1200))
until curl -s $URL | grep -q "\"commit\":\"$H"; do [ $SECONDS -gt $end ] && { echo "TIMEOUT: production not on $H"; curl -s $URL | head -c 300; exit 1; }; sleep 20; done
curl -s $URL | head -c 400; echo
# Run the newest smoke script from origin/main (the integrator worktree may hold an older copy); place it under the
# worktree's ignored .e2e folder so it resolves the repo's node_modules.
W=${ASW_WORKTREES_DIR:-$HOME/Downloads/asw-wt}/w29-play; mkdir -p $W/.e2e; git -C $W fetch -q origin main; git -C $W show origin/main:scripts/e2e/prod-smoke.mjs > $W/.e2e/prod-smoke-latest.mjs
cd $W && node .e2e/prod-smoke-latest.mjs 2>&1 | tail -6
