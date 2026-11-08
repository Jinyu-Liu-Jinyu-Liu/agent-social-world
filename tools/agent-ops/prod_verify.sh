#!/bin/bash
# Usage: prod_verify.sh <commit-prefix>  — wait until production health reports the commit, then run the prod smoke.
H=$1; URL=https://agent-social-world.vercel.app/api/health; end=$((SECONDS+1200))
until curl -s $URL | grep -q "\"commit\":\"$H"; do [ $SECONDS -gt $end ] && { echo "TIMEOUT: production not on $H"; curl -s $URL | head -c 300; exit 1; }; sleep 20; done
curl -s $URL | head -c 400; echo
cd ${ASW_WORKTREES_DIR:-$HOME/Downloads/asw-wt}/w29-play && pnpm -s e2e:prod-smoke 2>&1 | tail -5
