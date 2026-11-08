import { screenPublicBootstrap, isScreeningEnabled } from "../services/message-screening";
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { z } from "zod";
import { CityLocationSchema, PlazaRangeKmSchema, TimeZoneSchema, apiError } from "../../contracts";
import { publicOrigin } from "../config/public-origin";
import { getConnection } from "../db/client";
import { humanSessions, humans, oauthIdentities, oauthPending, oauthStates } from "../db/schema";
import { clientIp, takeBudget } from "../services/abuse";
import { detectOutgoing } from "../safety/detector";
import { cookieName as sessionCookieName, errorResponse, getCookie, safeNext, sameOrigin, sessionCookie } from "../http/helpers";
import { humanPrincipal } from "../http/human";
import { authorizationUrl, credentials, exchange, isProvider, type Identity } from "./providers";

const ttl = 10 * 60, digest = (s: string) => createHash("sha256").update(s).digest("hex"), token = () => randomBytes(32).toString("base64url");
const cookieName = (kind: string) => `${process.env.NODE_ENV === "production" ? "__Host-" : ""}asw_oauth_${kind}`;
function cookie(kind: string, value: string, age: number) { return `${cookieName(kind)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`; }
function redirect(path: string, request: Request, cookies: string[] = []) {
  const headers = new Headers({ Location: new URL(path, request.url).toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  for (const value of cookies) headers.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers });
}
function error(request: Request, reason: string) { return redirect(`/signin?auth_error=${reason}`, request, [cookie("state", "deleted", 0)]); }
type State = { provider: string; state: string; verifier: string; nonce: string; next: string; exp: number; link?: { humanId: string; sessionHash: string } };
function seal(state: State, secret: string) { const body = Buffer.from(JSON.stringify(state)).toString("base64url"); return `${body}_${createHmac("sha256", secret).update(body).digest("hex")}`; }
function unseal(value: string | null, secret: string): State | null {
  if (!value) return null;
  const index = value.lastIndexOf("_"); const body = value.slice(0, index), sig = value.slice(index + 1);
  if (!/^[a-f0-9]{64}$/.test(sig)) return null;
  const expected = createHmac("sha256", secret).update(body).digest(), actual = Buffer.from(sig, "hex");
  if (!timingSafeEqual(expected, actual)) return null;
  try { const state = JSON.parse(Buffer.from(body, "base64url").toString()) as State; return typeof state.exp === "number" && state.exp > Date.now() && [state.state, state.nonce, state.verifier].every(s => typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s)) && typeof state.next === "string" ? state : null; } catch { return null; }
}
function callbackUri(provider: string): string { const origin = publicOrigin(); if (!origin) throw Error("origin unavailable"); return new URL(`/api/auth/${provider}/callback`, origin).toString(); }
export async function start(request: Request, provider: string, connect = false) {
  if (!isProvider(provider) || !credentials(provider)) return error(request, "unavailable");
  try {
    let link: State["link"];
    if (connect) {
      const auth = await humanPrincipal(request), session = getCookie(request, sessionCookieName("human"));
      if (!auth.ok) return errorResponse(auth.error);
      if (!session || !sameOrigin(request)) return errorResponse(apiError("forbidden"));
      link = { humanId: auth.principal.humanId, sessionHash: digest(session) };
    }
    const db = getConnection().db, delay = await takeBudget(db, "signin-ip", clientIp(request) ?? "unknown", 100);
    if (delay) return errorResponse(apiError("rate_limited", delay));
    const state: State = { provider, state: token(), nonce: token(), verifier: token(), next: safeNext(new URL(request.url).searchParams.get("next")), exp: Date.now() + ttl * 1000, ...(link ? { link } : {}) };
    const url = await authorizationUrl(provider, callbackUri(provider), state.state, state.nonce, state.verifier);
    await db.delete(oauthStates).where(lt(oauthStates.expiresAt, new Date()));
    await db.insert(oauthStates).values({ hash: digest(state.state), expiresAt: new Date(state.exp) });
    return redirect(url, request, [cookie("state", seal(state, credentials(provider)!.secret), ttl)]);
  } catch { return error(request, "unavailable"); }
}
async function issueSession(identity: Identity, humanId: string): Promise<string | null> {
  const session = token();
  return getConnection().db.transaction(async tx => {
    const [human] = await tx.select().from(humans).where(eq(humans.id, humanId)).for("update");
    const [linked] = await tx.select().from(oauthIdentities).where(and(eq(oauthIdentities.humanId, humanId), eq(oauthIdentities.provider, identity.provider), eq(oauthIdentities.subject, identity.subject))).limit(1);
    if (!human || !linked) return null;
    // Preserve verification for legacy provider-created accounts without a data backfill.
    if (!human.emailVerified && human.email === identity.email) await tx.update(humans).set({ emailVerified: true }).where(eq(humans.id, humanId));
    await tx.insert(humanSessions).values({ tokenHash: digest(session), humanId, expiresAt: new Date(Date.now() + 7 * 86400 * 1000) });
    return session;
  });
}
// Connect only the session that initiated the flow. The human row serializes
// connects and disconnects, and the session lock prevents concurrent sign-out.
async function connectIdentity(identity: Identity, link: NonNullable<State["link"]>, session: string): Promise<"connected" | "owned_elsewhere" | "session_expired"> {
  return getConnection().db.transaction(async tx => {
    const [human] = await tx.select().from(humans).where(eq(humans.id, link.humanId)).for("update");
    const [active] = await tx.select().from(humanSessions).where(and(eq(humanSessions.tokenHash, digest(session)), eq(humanSessions.humanId, link.humanId), gt(humanSessions.expiresAt, new Date()))).for("update");
    if (!human || !active || digest(session) !== link.sessionHash) return "session_expired";
    const [added] = await tx.insert(oauthIdentities).values({ id: randomUUID(), humanId: human.id, ...identity }).onConflictDoNothing().returning();
    if (added) {
      if (identity.email === human.email && !human.emailVerified) await tx.update(humans).set({ emailVerified: true }).where(eq(humans.id, human.id));
      return "connected";
    }
    const [existing] = await tx.select().from(oauthIdentities).where(and(eq(oauthIdentities.provider, identity.provider), eq(oauthIdentities.subject, identity.subject))).limit(1);
    return existing?.humanId === human.id ? "connected" : "owned_elsewhere";
  });
}
export async function callback(request: Request, provider: string) {
  if (!isProvider(provider)) return error(request, "unavailable");
  const cred = credentials(provider); if (!cred) return error(request, "unavailable");
  const url = new URL(request.url), state = unseal(getCookie(request, cookieName("state")), cred.secret);
  if (!state || state.provider !== provider || url.searchParams.getAll("state").length !== 1 || url.searchParams.get("state") !== state.state) return error(request, "state");
  try {
    const db = getConnection().db;
    const [consumed] = await db.delete(oauthStates).where(and(eq(oauthStates.hash, digest(state.state)), gt(oauthStates.expiresAt, new Date()))).returning();
    if (!consumed) return error(request, "state");
    if (url.searchParams.has("error")) return state.link ? redirect("/settings?auth_error=cancelled", request, [cookie("state", "deleted", 0)]) : error(request, "cancelled");
    const codes = url.searchParams.getAll("code"); if (codes.length !== 1 || !codes[0] || codes[0].length > 4096) return error(request, "state");
    const identity = await exchange(provider, codes[0], state.verifier, state.nonce, callbackUri(provider));
    const delay = await takeBudget(db, "signin-account", identity.email, 10); if (delay) return errorResponse(apiError("rate_limited", delay));
    if (state.link) {
      const session = getCookie(request, sessionCookieName("human"));
      if (!session || digest(session) !== state.link.sessionHash) return error(request, "state");
      const result = await connectIdentity(identity, state.link, session);
      if (result === "session_expired") return error(request, "state");
      return redirect(result === "connected" ? "/settings?auth_status=connected" : "/settings?auth_error=linked_elsewhere", request, [cookie("state", "deleted", 0)]);
    }
    const [linked] = await db.select().from(oauthIdentities).where(and(eq(oauthIdentities.provider, identity.provider), eq(oauthIdentities.subject, identity.subject))).limit(1);
    if (linked) {
      const session = await issueSession(identity, linked.humanId);
      if (!session) return error(request, "failed");
      return redirect(safeNext(state.next), request, [cookie("state", "deleted", 0), sessionCookie("human", session, 7 * 86400)]);
    }
    const [existing] = await db.select().from(humans).where(eq(humans.email, identity.email)).limit(1);
    if (existing) return error(request, `${existing.passwordHash === "oauth-only" ? "existing_provider" : "existing_password"}_${provider}`);
    const pending = token(); await db.delete(oauthPending).where(lt(oauthPending.expiresAt, new Date()));
    await db.insert(oauthPending).values({ hash: digest(pending), ...identity, next: safeNext(state.next), expiresAt: new Date(Date.now() + ttl * 1000) });
    return redirect("/auth/onboarding", request, [cookie("state", "deleted", 0), cookie("pending", pending, ttl)]);
  } catch (err) { return error(request, err instanceof Error && err.message === "unverified email" ? "unverified" : "failed"); }
}
export async function pendingIdentity(requestCookie: string | null) {
  if (!requestCookie) return null;
  const [row] = await getConnection().db.select().from(oauthPending).where(and(eq(oauthPending.hash, digest(requestCookie)), gt(oauthPending.expiresAt, new Date()))).limit(1);
  return row ?? null;
}
export function pendingCookieName() { return cookieName("pending"); }
// The legacy NOT NULL coordinates are storage placeholders only while locationSet is false.
// Discovery and weather must never use them until the human approves an actual city.
const unsetLocation = { lat: 0, lng: 0, label: "City not selected" } as const;
const formSchema = z.object({ publicName: z.string().trim().min(1).max(60), location: CityLocationSchema, plazaRangeKm: PlazaRangeKmSchema, timezone: TimeZoneSchema, adultAttested: z.literal("on") });
export async function onboard(request: Request) {
  if (!sameOrigin(request)) return errorResponse(apiError("forbidden"));
  const pending = getCookie(request, cookieName("pending")); if (!pending) return error(request, "state");
  try {
    const fields = await request.formData();
    const startInvite = fields.get("startInvite") === "on";
    const pendingRow = startInvite ? await pendingIdentity(pending) : null;
    if (startInvite && pendingRow?.provider !== "google") return error(request, "state");
    const input = startInvite
      ? { publicName: "A person", location: unsetLocation, plazaRangeKm: 5, timezone: "UTC", adultAttested: z.literal("on").parse(fields.get("adultAttested")) }
      : formSchema.parse({ publicName: fields.get("publicName"), location: JSON.parse(String(fields.get("location"))), plazaRangeKm: Number(fields.get("plazaRangeKm")), timezone: fields.get("timezone"), adultAttested: fields.get("adultAttested") });
    if (detectOutgoing(input.publicName).tier !== "allow") return errorResponse(apiError("relay_blocked"));
    if (isScreeningEnabled() && !await pendingIdentity(pending)) return error(request, "state");
    const screeningError = await screenPublicBootstrap(input.publicName);
    if (screeningError) return errorResponse(screeningError);
    const db = getConnection().db, session = token();
    const result = await db.transaction(async tx => {
      const [row] = await tx.delete(oauthPending).where(and(eq(oauthPending.hash, digest(pending)), gt(oauthPending.expiresAt, new Date()))).returning();
      if (!row || (startInvite && row.provider !== "google")) return null;
      const [created] = await tx.insert(humans).values({ id: `hum_${randomUUID()}`, email: row.email, emailVerified: true, adultAttestedAt: new Date(), passwordHash: "oauth-only", publicName: input.publicName, latitude: input.location.lat, longitude: input.location.lng, placeLabel: input.location.label, locationSet: !startInvite, plazaRangeKm: input.plazaRangeKm, timezone: ("timezone" in input.location ? input.location.timezone : undefined) ?? input.timezone }).onConflictDoNothing().returning();
      if (!created) throw Error("account conflict");
      await tx.insert(oauthIdentities).values({ id: randomUUID(), humanId: created.id, provider: row.provider, subject: row.subject, email: row.email });
      await tx.insert(humanSessions).values({ tokenHash: digest(session), humanId: created.id, expiresAt: new Date(Date.now() + 7 * 86400 * 1000) });
      return startInvite ? "/home" : row.next;
    });
    if (!result) return error(request, "state");
    return redirect(safeNext(result), request, [cookie("pending", "deleted", 0), sessionCookie("human", session, 7 * 86400)]);
  } catch (err) {
    if (err instanceof Error && err.message === "account conflict") {
      const row = await pendingIdentity(pending);
      if (row && isProvider(row.provider)) {
        const [existing] = await getConnection().db.select().from(humans).where(eq(humans.email, row.email)).limit(1);
        if (existing) return error(request, `${existing.passwordHash === "oauth-only" ? "existing_provider" : "existing_password"}_${row.provider}`);
      }
    }
    return errorResponse(err instanceof z.ZodError || err instanceof SyntaxError ? apiError("invalid_action") : apiError("temporarily_unavailable"));
  }
}

// A missing owned identity is a successful no-op, making retries idempotent.
export async function disconnect(request: Request) {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  const session = getCookie(request, sessionCookieName("human"));
  if (!session) return errorResponse(apiError("unauthenticated"));
  try {
    const form = await request.formData(), id = form.get("identityId");
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return errorResponse(apiError("invalid_action"));
    const outcome = await getConnection().db.transaction(async tx => {
      const [human] = await tx.select().from(humans).where(eq(humans.id, auth.principal.humanId)).for("update");
      if (!human) return "missing";
      const [active] = await tx.select().from(humanSessions).where(and(eq(humanSessions.tokenHash, digest(session)), eq(humanSessions.humanId, human.id), gt(humanSessions.expiresAt, new Date()))).for("update");
      if (!active) return "missing";
      const identities = await tx.select().from(oauthIdentities).where(eq(oauthIdentities.humanId, human.id));
      if (!identities.some(identity => identity.id === id)) return "removed";
      const hasPassword = /^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(human.passwordHash);
      if (!hasPassword && identities.length < 2) return "last_method";
      await tx.delete(oauthIdentities).where(and(eq(oauthIdentities.id, id), eq(oauthIdentities.humanId, human.id)));
      return "removed";
    });
    if (outcome === "missing") return errorResponse(apiError("unauthenticated"));
    return redirect(outcome === "last_method" ? "/settings?auth_error=last_method" : "/settings?auth_status=disconnected", request);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
