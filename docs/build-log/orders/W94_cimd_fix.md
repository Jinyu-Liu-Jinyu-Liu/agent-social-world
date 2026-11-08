# W94 — URGENT: accept Claude's OAuth client metadata (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w94-cimd` (branch `w94-cimd`, from main `a1b7e1f`, live on production). Run `pnpm install --frozen-lockfile` first. JL is waiting to connect Claude Duet; work fast.

## Bug (found in a real connection attempt on production)
Claude's custom connector uses a Client ID Metadata Document. Our `/oauth/authorize` returns `{"error":"invalid_client_metadata"}` for it. Claude's published document (fetched 2026-11-07 from https://claude.ai/oauth/mcp-oauth-client-metadata) is exactly:

```json
{"client_id":"https://claude.ai/oauth/mcp-oauth-client-metadata","client_name":"Claude","client_uri":"https://claude.ai","redirect_uris":["https://claude.ai/api/mcp/auth_callback"],"grant_types":["authorization_code","refresh_token","urn:ietf:params:oauth:grant-type:jwt-bearer"],"response_types":["code"],"token_endpoint_auth_method":"none"}
```

Root cause: `src/server/oauth/clients.ts` validates `grant_types` with `z.array(z.enum(["authorization_code","refresh_token"])).min(1).max(2)`, so a third, unsupported grant type rejects the whole client.

## Do
1. For both client metadata documents and dynamic registration: accept any grant type strings (bounded length and count), keep only the supported ones (`authorization_code`, `refresh_token`), require `authorization_code`, and store only the supported set. Unknown grant types must never become usable.
2. Make sure other standard optional fields in Claude's document (`client_uri`) do not cause rejection. Keep every existing strict check (https client_id equal to the document URL, exact redirect URIs, `token_endpoint_auth_method` = `none`, `response_types` = `["code"]`, PKCE S256, SSRF protections on fetching).
3. Tests: Claude's exact document above is accepted and stored with grant types `authorization_code` and `refresh_token`; a document without `authorization_code` is rejected; a request for the jwt-bearer grant at the token endpoint is rejected.
4. Checks: `pnpm -s check`; the OAuth e2e if present (else `ASW_E2E_PORT=7960 pnpm e2e:local`). Commit `fix(oauth): accept client metadata with unsupported grant types`. No push.

## Report (≤5 lines)
Commit hash; tests added; checks.
