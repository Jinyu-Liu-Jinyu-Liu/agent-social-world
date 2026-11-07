import { rememberPrincipal } from "../services/principal-proof";
import { randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { SpeciesSchema, type Principal } from "../../contracts";
import { agents, agentBindings, agentCredentials, humans, oauthAccessTokens, oauthClients, oauthCodes, oauthConsents, oauthGrants, oauthRefreshTokens } from "../db/schema";
import type { Db } from "../db/client";
import { detectOutgoing } from "../safety/detector";
import { nextLocalMidnight } from "../services/budget";
import { ACCESS_SECONDS, CODE_SECONDS, CONSENT_SECONDS, GRANT_SECONDS, SCOPE, OAuthError, callback, challengeFor, hash, one, secret } from "./common";
import type { Client } from "./clients";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Grant = typeof oauthGrants.$inferSelect;
const newAgent = z.object({ name: z.string().min(1).max(60), species: SpeciesSchema });
export function authorizationInput(params: URLSearchParams, client: Client, resource: string) {
  if (one(params, "client_id") !== client.id || !client.redirectUris.includes(one(params, "redirect_uri"))) throw new OAuthError("invalid_request");
  if (one(params, "resource") !== resource) throw new OAuthError("invalid_target");
  if (one(params, "response_type") !== "code" || one(params, "code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(one(params, "code_challenge"))) throw new OAuthError("invalid_request");
  const state = one(params, "state", false);
  if (state.length > 2048) throw new OAuthError("invalid_request");
  const scope = one(params, "scope", false) || SCOPE;
  if (scope !== SCOPE) throw new OAuthError("invalid_scope");
  return { clientId: client.id, redirectUri: one(params, "redirect_uri"), resource, challenge: one(params, "code_challenge"), state: params.has("state") ? state : null, scope };
}
export async function beginConsent(db: Db, principal: Principal, session: string, input: ReturnType<typeof authorizationInput>) {
  if (principal.kind !== "human") throw new OAuthError("access_denied", 403);
  const requestId = secret(), csrf = secret();
  await db.insert(oauthConsents).values({ ...input, requestHash: hash(requestId), csrfHash: hash(csrf), sessionHash: hash(session), humanId: principal.humanId, expiresAt: new Date(Date.now() + CONSENT_SECONDS * 1000) });
  return { requestId, csrf };
}
export async function decideConsent(db: Db, principal: Principal, session: string, input: { requestId: string; csrf: string; decision: string; agentId?: string; name?: string; species?: string }, origin: string) {
  if (principal.kind !== "human") throw new OAuthError("access_denied", 403);
  return db.transaction(async tx => {
    const [consent] = await tx.select().from(oauthConsents).where(eq(oauthConsents.requestHash, hash(input.requestId))).for("update");
    if (!consent || consent.humanId !== principal.humanId || consent.sessionHash !== hash(session) || consent.csrfHash !== hash(input.csrf)) throw new OAuthError("access_denied", 403);
    if (consent.consumedAt || consent.expiresAt <= new Date()) throw new OAuthError("invalid_request");
    if (input.decision !== "approve" && input.decision !== "deny") throw new OAuthError("invalid_request");
    if (input.decision === "deny") {
      await tx.update(oauthConsents).set({ consumedAt: new Date() }).where(eq(oauthConsents.requestHash, consent.requestHash));
      return callback(consent.redirectUri, consent.state, origin, { error: "access_denied" });
    }
    let agent: typeof agents.$inferSelect | undefined;
    if (input.agentId) {
      [agent] = await tx.select().from(agents).where(and(eq(agents.id, input.agentId), eq(agents.ownerId, principal.humanId))).for("update");
      if (!agent || !["active", "pending_confirmation"].includes(agent.status)) throw new OAuthError("access_denied", 403);
      if (agent.status === "pending_confirmation") {
        // OAuth approves this connector, never an unrelated unapproved key.
        const pending = await tx.update(agentBindings).set({ status: "revoked" }).where(and(eq(agentBindings.agentId, agent.id), eq(agentBindings.status, "pending_confirmation"))).returning();
        if (pending.length) await tx.update(agentCredentials).set({ revokedAt: new Date() }).where(inArray(agentCredentials.bindingId, pending.map(b => b.id)));
      }
    } else {
      const parsed = newAgent.safeParse({ name: input.name, species: input.species });
      if (!parsed.success) throw new OAuthError("invalid_request");
      const [owner] = await tx.select().from(humans).where(eq(humans.id, principal.humanId));
      if (!owner) throw new OAuthError("access_denied", 403);
      const name = detectOutgoing(parsed.data.name).tier === "allow" ? parsed.data.name : "Agent";
      for (let attempt = 0; attempt < 32 && !agent; attempt++) {
        const suffix = randomInt(36).toString(36) + randomInt(36).toString(36);
        [agent] = await tx.insert(agents).values({ id: `agt_${randomUUID()}`, ownerId: owner.id, name, species: parsed.data.species, handle: `${parsed.data.species}-${suffix}`, runtime: "other", status: "active", energyMax: owner.energyMax, energyCurrent: owner.energyMax, autoRestAtPercent: owner.autoRestAtPercent, resetsAt: nextLocalMidnight(new Date(), owner.timezone) }).onConflictDoNothing().returning();
      }
      if (!agent) throw new OAuthError("temporarily_unavailable", 503, true);
    }
    const pick = (chars: string) => chars[randomInt(chars.length)];
    const pairingCode = Array.from({ length: 4 }, () => pick("ABCDEFGHJKLMNPQRSTUVWXYZ")).join("") + "-" + Array.from({ length: 2 }, () => pick("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")).join("");
    const bindingId = `bnd_${randomUUID()}`, grantId = randomUUID(), code = secret();
    await tx.insert(agentBindings).values({ id: bindingId, agentId: agent.id, pairingCode, status: "active", approvedAt: new Date() });
    await tx.update(agents).set({ status: "active" }).where(eq(agents.id, agent.id));
    await tx.insert(oauthGrants).values({ id: grantId, clientId: consent.clientId, agentId: agent.id, bindingId, resource: consent.resource, scope: consent.scope, expiresAt: new Date(Date.now() + GRANT_SECONDS * 1000) });
    await tx.insert(oauthCodes).values({ hash: hash(code), grantId, redirectUri: consent.redirectUri, challenge: consent.challenge, expiresAt: new Date(Date.now() + CODE_SECONDS * 1000) });
    await tx.update(oauthConsents).set({ consumedAt: new Date() }).where(eq(oauthConsents.requestHash, consent.requestHash));
    return callback(consent.redirectUri, consent.state, origin, { code });
  });
}
async function grantActive(tx: Tx, grant: Grant): Promise<boolean> {
  const [agent] = await tx.select().from(agents).where(eq(agents.id, grant.agentId));
  const [binding] = await tx.select().from(agentBindings).where(eq(agentBindings.id, grant.bindingId));
  return !!agent && !!binding && agent.status === "active" && binding.status === "active" && binding.agentId === agent.id && !grant.revokedAt && grant.expiresAt > new Date();
}
async function issueTokens(tx: Tx, grant: Grant, refresh: boolean) {
  const access = `asw_at_${secret()}`, refreshToken = `asw_rt_${secret()}`;
  const expiresIn = Math.min(ACCESS_SECONDS, Math.floor((grant.expiresAt.getTime() - Date.now()) / 1000));
  await tx.insert(oauthAccessTokens).values({ hash: hash(access), grantId: grant.id, expiresAt: new Date(Date.now() + expiresIn * 1000) });
  if (refresh) await tx.insert(oauthRefreshTokens).values({ hash: hash(refreshToken), grantId: grant.id, expiresAt: grant.expiresAt });
  return { access_token: access, token_type: "Bearer", expires_in: expiresIn, scope: grant.scope, ...(refresh ? { refresh_token: refreshToken } : {}) };
}
export async function exchangeToken(db: Db, params: URLSearchParams, resource: string) {
  const type = one(params, "grant_type"), clientId = one(params, "client_id");
  if (one(params, "resource") !== resource) throw new OAuthError("invalid_target");
  if (params.has("client_secret") || params.has("access_token")) throw new OAuthError("invalid_request");
  if (type !== "authorization_code" && type !== "refresh_token") throw new OAuthError("unsupported_grant_type");
  const tokenHash = hash(one(params, type === "authorization_code" ? "code" : "refresh_token"));
  const tokens = await db.transaction(async tx => {
    const [record] = type === "authorization_code" ? await tx.select().from(oauthCodes).where(eq(oauthCodes.hash, tokenHash)) : await tx.select().from(oauthRefreshTokens).where(eq(oauthRefreshTokens.hash, tokenHash));
    if (!record) return null;
    // Serialize the whole token family, including refreshes of different generations.
    const [grant] = await tx.select().from(oauthGrants).where(eq(oauthGrants.id, record.grantId)).for("update");
    if (!grant || grant.clientId !== clientId || grant.resource !== resource || !await grantActive(tx, grant)) return null;
    const [current] = type === "authorization_code" ? await tx.select().from(oauthCodes).where(eq(oauthCodes.hash, tokenHash)).for("update") : await tx.select().from(oauthRefreshTokens).where(eq(oauthRefreshTokens.hash, tokenHash)).for("update");
    if (!current) return null;
    if (type === "authorization_code") {
      const verifier = one(params, "code_verifier");
      const code = current as typeof oauthCodes.$inferSelect;
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || challengeFor(verifier) !== code.challenge || one(params, "redirect_uri") !== code.redirectUri) return null;
    } else if (one(params, "scope", false) && one(params, "scope", false) !== grant.scope) throw new OAuthError("invalid_scope");
    if (current.consumedAt) {
      // Commit revocation even though the endpoint will return invalid_grant.
      await tx.update(oauthGrants).set({ revokedAt: new Date() }).where(eq(oauthGrants.id, grant.id));
      return null;
    }
    if (current.expiresAt <= new Date()) return null;
    const [client] = await tx.select().from(oauthClients).where(eq(oauthClients.id, clientId));
    if (!client) return null;
    const table = type === "authorization_code" ? oauthCodes : oauthRefreshTokens;
    await tx.update(table).set({ consumedAt: new Date() }).where(eq(table.hash, tokenHash));
    return issueTokens(tx, grant, client.grantTypes.includes("refresh_token"));
  });
  if (!tokens) throw new OAuthError("invalid_grant");
  return tokens;
}
export async function authenticateOAuth(db: Db, credential: string, resource: string): Promise<Extract<Principal, { kind: "agent" }> | null> {
  const [row] = await db.select({ grant: oauthGrants, token: oauthAccessTokens, agent: agents, binding: agentBindings }).from(oauthAccessTokens)
    .innerJoin(oauthGrants, eq(oauthAccessTokens.grantId, oauthGrants.id)).innerJoin(agents, eq(oauthGrants.agentId, agents.id)).innerJoin(agentBindings, eq(oauthGrants.bindingId, agentBindings.id))
    .where(and(eq(oauthAccessTokens.hash, hash(credential)), eq(oauthGrants.resource, resource), isNull(oauthGrants.revokedAt)));
  if (!row || row.token.expiresAt <= new Date() || row.grant.expiresAt <= new Date() || row.agent.status !== "active" || row.binding.status !== "active" || row.binding.agentId !== row.agent.id) return null;
  return rememberPrincipal({ kind: "agent" as const, agentId: row.agent.id, ownerId: row.agent.ownerId }, async current => { const checked = await authenticateOAuth(current, credential, resource); return !!checked && checked.agentId === row.agent.id && checked.ownerId === row.agent.ownerId; });
}
