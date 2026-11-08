#!/bin/bash
# Round-1 fan-out after W0c: create worktrees from main and build full order packets. Launching is done separately.
set -euo pipefail
REPO=${ASW_REPO_DIR:-$HOME/Downloads/agent-social-world}
WT=${ASW_WORKTREES_DIR:-$HOME/Downloads/asw-wt}
O=${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}/orders
cd "$REPO"
for spec in "w1-backend:W1_backend" "w2-shells:W2_shells" "w3-human:W3_human" "w4-activities:W4_activities" "w5-team:W5_team_docs" "w7-world:W7_world_data_bible"; do
  br=${spec%%:*}; ord=${spec##*:}
  if [ ! -d "$WT/$br" ]; then git worktree add -q "$WT/$br" -b "$br" main; fi
  { cat "$O/$ord.md"; printf '\n\n---\n\n'; cat "$O/_PARALLEL_CONTEXT.md"; } > "$O/${ord}_full.md"
  echo "ready $br -> $O/${ord}_full.md ($(git -C "$WT/$br" rev-parse --short HEAD))"
done
git worktree list
