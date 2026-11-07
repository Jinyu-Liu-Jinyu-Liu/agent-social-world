import { randomBytes, timingSafeEqual } from "node:crypto";
import { getCookie, sameOrigin } from "./helpers";

export const csrfCookie = "__Host-asw_csrf";
export function newCsrfToken(): string { return randomBytes(32).toString("base64url"); }
export function csrfSetCookie(token: string): string { return `${csrfCookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax`; }
export function validFormOrigin(request: Request, form: FormData): boolean {
  if (sameOrigin(request)) return true;
  const cookie = getCookie(request, csrfCookie), field = form.get("csrfToken");
  if (!cookie || typeof field !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(cookie) || !/^[A-Za-z0-9_-]{43}$/.test(field)) return false;
  return timingSafeEqual(Buffer.from(cookie), Buffer.from(field));
}
