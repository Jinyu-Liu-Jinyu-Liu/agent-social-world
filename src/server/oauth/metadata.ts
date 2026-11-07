import { issuer, resourceFor, SCOPE } from "./common";
export function protectedMetadata(request: Request) {
  return { resource: resourceFor(request), authorization_servers: [issuer(request)], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_name: "Agent Social World" };
}
export function serverMetadata(request: Request) {
  const base = issuer(request);
  return { issuer: base, authorization_endpoint: `${base}/oauth/authorize`, token_endpoint: `${base}/oauth/token`, registration_endpoint: `${base}/oauth/register`, response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], token_endpoint_auth_methods_supported: ["none"], code_challenge_methods_supported: ["S256"], scopes_supported: [SCOPE], client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true };
}
export function challenge(request: Request, invalid = false): Response {
  return new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": `Bearer realm="asw", resource_metadata="${issuer(request)}/.well-known/oauth-protected-resource"${invalid ? ', error="invalid_token"' : ""}`, "Cache-Control": "no-store" } });
}
export const metadataHeaders = { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
