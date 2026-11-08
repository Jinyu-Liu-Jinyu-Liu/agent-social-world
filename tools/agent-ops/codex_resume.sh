#!/bin/bash
# Resume a finished Codex worker session with a follow-up order (keeps its context).
# usage: codex_resume.sh NAME WORKDIR SESSION_ID FOLLOWUP.md [EFFORT]
set -u
# Cap test parallelism per worker (load hit 268 on 10 cores with 9 workers, 2026-11-07).
export VITEST_MAX_WORKERS=${VITEST_MAX_WORKERS:-2}
[ "$#" -ge 4 ] || { echo 'usage: codex_resume.sh NAME WORKDIR SESSION_ID FOLLOWUP.md [EFFORT]' >&2; exit 2; }
NAME=$1; WD=$2; SID=$3; MSGF=$4; EFFORT=${5:-high}
# Resolve the follow-up path before the worker cds into WD (a relative path became an empty prompt on 2026-11-07).
case "$MSGF" in /*) ;; *) MSGF="$(cd "$(dirname "$MSGF")" && pwd)/$(basename "$MSGF")";; esac
[ -s "$MSGF" ] || { echo "follow-up file missing or empty: $MSGF" >&2; exit 2; }
MODEL=${ASW_CODEX_MODEL:-gpt-6.1-terra}
case "$MODEL" in gpt-6-astra*|gpt-daybreak*) echo "model $MODEL is above the Sol cap" >&2; exit 2;; esac
TIER=${ASW_CODEX_TIER:-default}
OPS=${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}
# Tier override file (JL 2026-11-07: use the ultrafast tier to finish by 15:00).
[ -z "${ASW_CODEX_TIER:-}" ] && [ -s "$OPS/.tier" ] && TIER=$(cat "$OPS/.tier")
TS=$(date '+%Y%m%d-%H%M%S'); OUT=$OPS/runs/$NAME-$TS; mkdir -p "$OUT" || exit 2
cp "$MSGF" "$OUT/packet.md"
CODEX=/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex
printf 'resume=%s model=%s effort=%s tier=%s wd=%s started=%s\n' "$SID" "$MODEL" "$EFFORT" "$TIER" "$WD" "$(date '+%F %T')" > "$OUT/meta"
echo "$OUT"
( cd "$WD" && "$CODEX" exec resume "$SID" -m "$MODEL" -c model_reasoning_effort="$EFFORT" -c service_tier="$TIER" \
    --skip-git-repo-check -o "$OUT/last.md" "$(cat "$MSGF")" < /dev/null > "$OUT/run.log" 2>&1
  echo "rc=$? ended=$(date '+%F %T')" > "$OUT/status" )
cat "$OUT/status"
