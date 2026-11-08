#!/bin/bash
# Poll production logs once a minute; append one summary line to events.log when there is MCP or Model Armor traffic, or any error.
V=~/.npm/_npx/67eb4586ca667318/node_modules/.bin/vercel; E=${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}/.secretary/events.log
cd ${ASW_REPO_DIR:-$HOME/Downloads/agent-social-world} || exit 1
while true; do
  a=$($V logs --environment production --since 1m --query armor 2>/dev/null | grep -v '"type":"summary"' || true)
  m=$($V logs --environment production --since 1m --query mcp 2>/dev/null | grep -v '"type":"summary"' || true)
  x=$($V logs --environment production --since 1m --query error 2>/dev/null | grep -v '"type":"summary"' | grep '"level":"error"' || true)
  na=$(printf '%s' "$a" | grep -c . || true); nm=$(printf '%s' "$m" | grep -c . || true); nx=$(printf '%s' "$x" | grep -c . || true)
  ea=$(printf '%s' "$a$m" | grep -c '"level":"error"' || true)
  if [ "${na:-0}" -gt 0 ] || [ "${nm:-0}" -gt 0 ] || [ "${nx:-0}" -gt 0 ]; then
    sig="$([ "${na:-0}" -gt 0 ] && echo A)$([ "${nm:-0}" -gt 0 ] && echo M)$([ "${nx:-0}" -gt 0 ] && echo X)$(printf '%s' "$x" | grep -oE 'Timeout Error|[A-Z][a-z]+Error' | sort -u | tr -d '\n')"
    now=$(date +%s)
    if [ "$sig" != "${last_sig:-}" ] || [ $((now - ${last_emit:-0})) -ge 600 ]; then
      echo "$(date +%H:%M:%S) ARMOR prod: $na armor, $nm mcp, $nx error lines (armor/mcp error-like $ea) in last minute [repeats of the same kind are reported at most every 10 min]" >> $E
      last_sig=$sig; last_emit=$now
    fi
    [ "${nx:-0}" -gt 0 ] && printf '%s\n' "$x" | tail -3 | cut -c1-300 >> ${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}/.secretary/prod_errors.log
  fi
  sleep 60
done
