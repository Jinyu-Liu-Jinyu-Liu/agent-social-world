import { afterEach, expect, test, vi } from "vitest";
import { publicOrigin } from "./public-origin";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
test("resolves configured origins in priority order", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://primary.example/");
  vi.stubEnv("APP_BASE_URL", "https://legacy.example");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "vercel.example");
  expect(publicOrigin()?.origin).toBe("https://primary.example");
  vi.stubEnv("ASW_PUBLIC_ORIGIN", "");
  expect(publicOrigin()?.origin).toBe("https://legacy.example");
  vi.stubEnv("APP_BASE_URL", "");
  expect(publicOrigin()?.origin).toBe("https://vercel.example");
});
test.each(["http://example.test", "https://u:p@example.test", "https://example.test/path", "https://example.test/?q=1", "https://example.test/#x"])("rejects invalid origin %s", value => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_PUBLIC_ORIGIN", value);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(publicOrigin()).toBeNull(); expect(log).toHaveBeenCalledOnce();
});
test("uses localhost only outside production", () => {
  vi.stubEnv("ASW_PUBLIC_ORIGIN", ""); vi.stubEnv("APP_BASE_URL", ""); vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  vi.stubEnv("NODE_ENV", "development"); expect(publicOrigin()?.origin).toBe("https://localhost:3000");
  vi.stubEnv("NODE_ENV", "production");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(publicOrigin()).toBeNull(); expect(log).toHaveBeenCalledOnce();
});
