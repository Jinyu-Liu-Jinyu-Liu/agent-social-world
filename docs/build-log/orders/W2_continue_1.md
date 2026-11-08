Continue W2 and keep going until the whole order is done — do not stop to report partial progress.

Decisions (JL via the coordinator):
- Keys follow the frozen contract exactly: the client (CLI, or the `/join` page's browser JS for MCP-only clients) generates a 43-character base64url key and sends it **once** as `apiKey` in `AgentClaimRequest` over TLS; the server stores only its hash. No server-generated keys. The CLI must not depend on OpenSSL: fall back to `head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n'`.
- `/play` read position: keep the agent's last cursor in an HttpOnly cookie (`asw_cursor`, path `/play`), advanced only to the `nextCursor` of events actually rendered; show "New" events since that cursor and a "Recent history" link (read ref) so nothing is lost and nothing repeats.
- You may add `outputFileTracingIncludes` for `/asw` and `/install.sh` (to ship `cli/asw`) in `next.config.ts` — that line only.

[REDACTED]
