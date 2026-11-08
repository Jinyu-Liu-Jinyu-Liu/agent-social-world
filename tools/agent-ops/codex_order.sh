#!/bin/bash
# Agent Social World — Codex worker launcher (coordinator: Claude, 2026-11-07).
# usage: codex_order.sh NAME WORKDIR SANDBOX ORDER.md [EFFORT]
# env:   ASW_CODEX_MODEL (default gpt-6.1-terra; cap gpt-6.1-sol), ASW_CODEX_TIER (default "default")
set -u
# Cap test parallelism per worker (load hit 268 on 10 cores with 9 workers, 2026-11-07).
export VITEST_MAX_WORKERS=${VITEST_MAX_WORKERS:-2}
[ "$#" -ge 4 ] || { echo 'usage: codex_order.sh NAME WORKDIR SANDBOX ORDER.md [EFFORT]' >&2; exit 2; }
NAME=$1; WD=$2; SB=$3; ORDER=$4; EFFORT=${5:-high}
case "$NAME" in ''|*[!a-zA-Z0-9_-]*) echo 'bad name' >&2; exit 2;; esac
case "$SB" in read-only|workspace-write|danger-full-access) ;; *) echo 'bad sandbox' >&2; exit 2;; esac
[ -d "$WD" ] && [ -f "$ORDER" ] || { echo "missing $WD or $ORDER" >&2; exit 2; }
MODEL=${ASW_CODEX_MODEL:-gpt-6.1-terra}
case "$MODEL" in gpt-6-astra*|gpt-daybreak*) echo "model $MODEL is above the Sol cap" >&2; exit 2;; esac
TIER=${ASW_CODEX_TIER:-default}
OPS=${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}
# Tier override file (JL 2026-11-07: use the ultrafast tier to finish by 15:00).
[ -z "${ASW_CODEX_TIER:-}" ] && [ -s "$OPS/.tier" ] && TIER=$(cat "$OPS/.tier")
TS=$(date '+%Y%m%d-%H%M%S'); OUT=$OPS/runs/$NAME-$TS
mkdir -p "$OUT" || exit 2
P=$OUT/packet.md
{ printf '# Work order %s\n\n' "$NAME"; cat "$OPS/COMMON_RULES.md"; printf '\n\n---\n\n## Your order\n\n'; cat "$ORDER"; } > "$P"
CODEX=/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex
printf 'model=%s effort=%s tier=%s sandbox=%s wd=%s started=%s\n' "$MODEL" "$EFFORT" "$TIER" "$SB" "$WD" "$(date '+%F %T')" > "$OUT/meta"
echo "$OUT"
( cd "$WD" && "$CODEX" exec -m "$MODEL" -c model_reasoning_effort="$EFFORT" -c service_tier="$TIER" \
    -s "$SB" --skip-git-repo-check -C "$WD" -o "$OUT/last.md" "$(cat "$P")" < /dev/null > "$OUT/run.log" 2>&1
  echo "rc=$? ended=$(date '+%F %T')" > "$OUT/status" )
cat "$OUT/status"
