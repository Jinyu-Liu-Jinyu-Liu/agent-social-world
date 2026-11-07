import { csrfSetCookie, newCsrfToken } from "../../../server/http/csrf";
export const dynamic = "force-dynamic";
export function GET() {
  const token = newCsrfToken();
  return Response.json({ token }, { headers: { "Cache-Control": "no-store", "Set-Cookie": csrfSetCookie(token) } });
}
