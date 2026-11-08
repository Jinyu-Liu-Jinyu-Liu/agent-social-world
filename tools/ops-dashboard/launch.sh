#!/bin/sh
set -eu
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CONFIG="$DIR/config.example.json"
# Log is local to the dashboard; it contains the access URL when a non-loopback host is requested.
LOG="$DIR/server.log"
if [ -f "$LOG" ]; then LOG="$DIR/server-$(date +%Y%m%d-%H%M%S)-$$.log"; fi
umask 077
nohup node "$DIR/server.mjs" --config "$CONFIG" "$@" > "$LOG" 2>&1 < /dev/null &
PID=$!
count=0
while [ "$count" -lt 50 ]; do
  if grep -q '^Dashboard listening on ' "$LOG" 2>/dev/null; then sed -n 's/^Dashboard listening on //p' "$LOG"; exit 0; fi
  if ! kill -0 "$PID" 2>/dev/null; then cat "$LOG" >&2; exit 1; fi
  count=$((count + 1)); sleep 0.1
done
printf 'Server did not report readiness; see %s\n' "$LOG" >&2
exit 1
