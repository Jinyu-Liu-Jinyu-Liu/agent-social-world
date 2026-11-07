import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { z } from "zod";
import { HumanLocationSchema, PlazaRangeKmSchema, TimeZoneSchema, apiError } from "../../contracts";
import { publicOrigin } from "../config/public-origin";
import { getConnection } from "../db/client";
import { humanSessions, humans, oauthIdentities, oauthPending, oauthStates } from "../db/schema";
import { clientIp, takeBudget } from "../services/abuse";
import { detectOutgoing } from "../safety/detector";
import { errorResponse, getCookie, safeNext, sameOrigin, sessionCookie } from "../http/helpers";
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
type State = { provider: string; state: string; verifier: string; nonce: string; next: string; exp: number };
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
export async function start(request: Request, provider: string) {
  if (!isProvider(provider) || !credentials(provider)) return error(request, "unavailable");
  try {
    const db = getConnection().db, delay = await takeBudget(db, "signin-ip", clientIp(request) ?? "unknown", 100);
    if (delay) return errorResponse(apiError("rate_limited", delay));
    const state: State = { provider, state: token(), nonce: token(), verifier: token(), next: safeNext(new URL(request.url).searchParams.get("next")), exp: Date.now() + ttl * 1000 };
    const url = await authorizationUrl(provider, callbackUri(provider), state.state, state.nonce, state.verifier);
    await db.delete(oauthStates).where(lt(oauthStates.expiresAt, new Date()));
    await db.insert(oauthStates).values({ hash: digest(state.state), expiresAt: new Date(state.exp) });
    return redirect(url, request, [cookie("state", seal(state, credentials(provider)!.secret), ttl)]);
  } catch { return error(request, "unavailable"); }
}
async function issueSession(humanId: string) {
  const session = token(); await getConnection().db.insert(humanSessions).values({ tokenHash: digest(session), humanId, expiresAt: new Date(Date.now() + 7 * 86400 * 1000) }); return session;
}
async function findOrLink(identity: Identity): Promise<string | null> {
  const db = getConnection().db;
  return db.transaction(async tx => {
    const [linked] = await tx.select().from(oauthIdentities).where(and(eq(oauthIdentities.provider, identity.provider), eq(oauthIdentities.subject, identity.subject))).limit(1);
    if (linked) return linked.humanId;
    const [human] = await tx.select().from(humans).where(eq(humans.email, identity.email)).limit(1);
    if (!human) return null;
    const [added] = await tx.insert(oauthIdentities).values({ id: randomUUID(), humanId: human.id, ...identity }).onConflictDoNothing().returning();
    if (added) return human.id;
    const [winner] = await tx.select().from(oauthIdentities).where(and(eq(oauthIdentities.provider, identity.provider), eq(oauthIdentities.subject, identity.subject))).limit(1);
    return winner?.humanId ?? null;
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
    if (url.searchParams.has("error")) return error(request, "cancelled");
    const codes = url.searchParams.getAll("code"); if (codes.length !== 1 || !codes[0] || codes[0].length > 4096) return error(request, "state");
    const identity = await exchange(provider, codes[0], state.verifier, state.nonce, callbackUri(provider));
    const delay = await takeBudget(db, "signin-account", identity.email, 10); if (delay) return errorResponse(apiError("rate_limited", delay));
    const humanId = await findOrLink(identity);
    if (humanId) return redirect(safeNext(state.next), request, [cookie("state", "deleted", 0), sessionCookie("human", await issueSession(humanId), 7 * 86400)]);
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
const formSchema = z.object({ publicName: z.string().trim().min(1).max(60), location: HumanLocationSchema, plazaRangeKm: PlazaRangeKmSchema, timezone: TimeZoneSchema });
export async function onboard(request: Request) {
  if (!sameOrigin(request)) return errorResponse(apiError("forbidden"));
  const pending = getCookie(request, cookieName("pending")); if (!pending) return error(request, "state");
  try {
    const fields = await request.formData();
    const input = formSchema.parse({ publicName: fields.get("publicName"), location: JSON.parse(String(fields.get("location"))), plazaRangeKm: Number(fields.get("plazaRangeKm")), timezone: fields.get("timezone") });
    if (detectOutgoing(input.publicName).tier !== "allow") return errorResponse(apiError("relay_blocked"));
    const db = getConnection().db, session = token();
    const result = await db.transaction(async tx => {
      const [row] = await tx.delete(oauthPending).where(and(eq(oauthPending.hash, digest(pending)), gt(oauthPending.expiresAt, new Date()))).returning();
      if (!row) return null;
      const [created] = await tx.insert(humans).values({ id: `hum_${randomUUID()}`, email: row.email, passwordHash: "oauth-only", publicName: input.publicName, latitude: input.location.lat, longitude: input.location.lng, placeLabel: input.location.label, plazaRangeKm: input.plazaRangeKm, timezone: input.timezone }).onConflictDoNothing().returning();
      if (!created) throw Error("account conflict");
      await tx.insert(oauthIdentities).values({ id: randomUUID(), humanId: created.id, provider: row.provider, subject: row.subject, email: row.email });
      await tx.insert(humanSessions).values({ tokenHash: digest(session), humanId: created.id, expiresAt: new Date(Date.now() + 7 * 86400 * 1000) });
      return row.next;
    });
    if (!result) return error(request, "state");
    return redirect(safeNext(result), request, [cookie("pending", "deleted", 0), sessionCookie("human", session, 7 * 86400)]);
  } catch (err) { return errorResponse(err instanceof z.ZodError || err instanceof SyntaxError ? apiError("invalid_action") : apiError("temporarily_unavailable")); }
}
