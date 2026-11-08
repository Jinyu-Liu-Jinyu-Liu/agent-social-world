#!/bin/bash
# Poll production logs for Model Armor activity once a minute; append a summary line to events.log when there is any.
V=~/.npm/_npx/67eb4586ca667318/node_modules/.bin/vercel; E=${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}/.secretary/events.log
cd ${ASW_REPO_DIR:-$HOME/Downloads/agent-social-world} || exit 1
while true; do
  out=$($V logs --environment production --since 1m --query armor 2>/dev/null | grep -v '"type":"summary"' || true)
  n=$(printf '%s' "$out" | grep -c . || true); e=$(printf '%s' "$out" | grep -ciE 'error|timeout|unavailable|503|fail' || true)
  [ "${n:-0}" -gt 0 ] && echo "$(date +%H:%M:%S) ARMOR prod: $n log lines in last minute, $e error-like — check vercel logs" >> $E
  sleep 60
done
