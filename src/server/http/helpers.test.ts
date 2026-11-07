import { expect, test, vi } from "vitest";
import { cookieName, getCookie, safeNext, sameOrigin, sessionCookie } from "./helpers";
test("cookie, origin and redirect helpers avoid cross-origin or ambiguous inputs", () => {
  expect(cookieName("human", true)).toBe("__Host-asw_human");
  expect(sessionCookie("agent", "abc_123", 100, true)).toContain("; Secure");
  expect(sameOrigin(new Request("https://example.com/api", { headers: { origin: "https://example.com" } }))).toBe(true);
  expect(sameOrigin(new Request("https://example.com/api", { headers: { origin: "https://evil.example" } }))).toBe(false);
  expect(getCookie(new Request("https://example.com", { headers: { cookie: "asw_agent=a; asw_agent=b" } }), "asw_agent")).toBeNull();
  expect(safeNext("//evil.example")).toBe("/home");
  expect(safeNext("/home?tab=agent")).toBe("/home?tab=agent");
});
test("production uses the configured public origin rather than an internal host", () => {
  try {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
    expect(sameOrigin(new Request("http://internal/api", { headers: { origin: "https://public.example" } }))).toBe(true);
    expect(sameOrigin(new Request("http://internal/api", { headers: { origin: "http://internal" } }))).toBe(false);
    vi.stubEnv("ASW_PUBLIC_ORIGIN", "");
    expect(sameOrigin(new Request("http://internal/api", { headers: { origin: "http://internal" } }))).toBe(false);
  } finally { vi.unstubAllEnvs(); }
});
