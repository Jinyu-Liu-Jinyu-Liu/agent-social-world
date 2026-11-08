import { humanInputError } from "./human-errors";
import { z } from "zod";
import { HumanSignUpRequestSchema, SignInRequestSchema, IdempotencyKeySchema, apiError } from "../../contracts";
import { getConnection } from "../db/client";
import { signIn, signOutSession, signUpHuman } from "../services/identity";
import { clientIp, takeBudget } from "../services/abuse";
import { humanPrincipal } from "./human";
import { cookieName, errorResponse, getCookie, safeNext, sameOrigin, sessionCookie } from "./helpers";
const signInSchema = SignInRequestSchema;
const signUpSchema = HumanSignUpRequestSchema;
// The invitation-first form defers profile data until the owner approves an agent draft.
const inviteSignUpSchema = signUpSchema.pick({ email: true, password: true, adultAttested: true, idempotencyKey: true }).extend({ startInvite: z.literal(true) }).strict();
async function input(request: Request) {
  const form = (request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded");
  if (!form) return { data: await request.json() as unknown, form, next: "/home" };
  const fields = new URLSearchParams(await request.text());
  const next = safeNext(fields.get("next")); fields.delete("next");
  const data: Record<string, unknown> = Object.fromEntries(fields);
  if (typeof data.location === "string") data.location = JSON.parse(data.location);
  if (data.adultAttested === "on") data.adultAttested = true;
  if (data.startInvite === "on") data.startInvite = true;
  if (typeof data.plazaRangeKm === "string") data.plazaRangeKm = Number(data.plazaRangeKm);
  return { data, form, next };
}
export async function authHandler(request: Request, operation: "signup" | "signin"): Promise<Response> {
  if (request.headers.has("origin") && !sameOrigin(request)) return errorResponse(apiError("forbidden"));
  try {
    const body = await input(request);
    const db = getConnection().db;
    const invitation = operation === "signup" && body.data !== null && typeof body.data === "object" && "startInvite" in body.data && body.data.startInvite === true ? inviteSignUpSchema.parse(body.data) : null;
    const signup = operation === "signup" ? invitation ? { email: invitation.email, password: invitation.password, adultAttested: invitation.adultAttested, idempotencyKey: invitation.idempotencyKey, publicName: "A person", location: { lat: 0, lng: 0, label: "City not selected", country: "Not selected", timezone: "UTC" }, plazaRangeKm: 5 as const, timezone: "UTC" } : signUpSchema.parse(body.data) : null;
    if (signup) {
      // Match sign-in's shared-IP ceiling; retain its per-account protection too.
      const ipDelay = await takeBudget(db, "signup-ip", clientIp(request) ?? "unknown", 100);
      if (ipDelay) return errorResponse(apiError("rate_limited", ipDelay));
      const accountDelay = await takeBudget(db, "signup-account", signup.email.trim().toLowerCase(), 10);
      if (accountDelay) return errorResponse(apiError("rate_limited", accountDelay));
      const globalDelay = await takeBudget(db, "signup-global", "all", 300);
      if (globalDelay) return errorResponse(apiError("rate_limited", globalDelay));
    }
    if (operation === "signin") {
      const candidate = body.data as { email?: unknown };
      const email = typeof candidate?.email === "string" ? candidate.email.trim().toLowerCase().slice(0, 320) : "malformed";
      const ip = clientIp(request);
      // Check the IP first so rejected address floods cannot allocate account buckets.
      const ipDelay = await takeBudget(db, "signin-ip", ip ?? "unknown", 100);
      if (ipDelay) return errorResponse(apiError("rate_limited", ipDelay));
      const delay = await takeBudget(db, "signin-account", email, 10);
      if (delay) return errorResponse(apiError("rate_limited", delay));
    }
    const result = operation === "signup" ? await signUpHuman(null, db, signup!, { deferProfile: !!invitation }) : await signIn(null, db, signInSchema.parse(body.data));
    if (!result.ok) return errorResponse(result.error);
    const headers = new Headers({ "Cache-Control": "no-store", "Set-Cookie": sessionCookie("human", result.value.sessionToken, 7 * 24 * 60 * 60) });
    if (body.form) { headers.set("Location", new URL(body.next, request.url).toString()); return new Response(null, { status: 303, headers }); }
    return Response.json({ human: result.value.human, expiresAt: result.value.expiresAt }, { headers });
  } catch (error) { return humanInputError(error, "Check your account details and try again.", operation === "signin"); }
}
export async function signOutHandler(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request, true);
  if (!auth.ok) return errorResponse(auth.error);
  const token = getCookie(request, cookieName("human"));
  if (!token) return errorResponse(apiError("unauthenticated"));
  try {
    const body = await input(request);
    z.object({ idempotencyKey: IdempotencyKeySchema }).strict().parse(body.data);
    const result = await signOutSession(auth.principal, getConnection().db, token);
    if (!result.ok) return errorResponse(result.error);
    const headers = new Headers({ "Cache-Control": "no-store", "Set-Cookie": sessionCookie("human", "deleted", 0) });
    if (body.form) { headers.set("Location", new URL("/", request.url).toString()); return new Response(null, { status: 303, headers }); }
    return Response.json({ ok: true }, { headers });
  } catch (error) { return humanInputError(error); }
}
