#!/bin/bash
# Poll production logs once a minute; append a summary line to events.log when Model Armor or MCP traffic appears.
V=~/.npm/_npx/67eb4586ca667318/node_modules/.bin/vercel; E=${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}/.secretary/events.log
cd ${ASW_REPO_DIR:-$HOME/Downloads/agent-social-world} || exit 1
while true; do
  a=$($V logs --environment production --since 1m --query armor 2>/dev/null | grep -v '"type":"summary"' || true)
  m=$($V logs --environment production --since 1m --query mcp 2>/dev/null | grep -v '"type":"summary"' || true)
  na=$(printf '%s' "$a" | grep -c . || true); ea=$(printf '%s' "$a$m" | grep -ciE 'error|timeout|unavailable|503|504|fail' || true); nm=$(printf '%s' "$m" | grep -c . || true)
  [ "${na:-0}" -gt 0 ] || [ "${nm:-0}" -gt 0 ] && echo "$(date +%H:%M:%S) ARMOR prod: $na armor lines, $nm mcp lines, $ea error-like in last minute" >> $E
  sleep 60
done
