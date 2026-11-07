import { afterEach, expect, test, vi } from "vitest";
import { POST } from "./route";
afterEach(() => vi.unstubAllEnvs());
test("sweep denies missing and incorrect secrets without accessing the database", async () => {
  vi.stubEnv("ASW_CRON_SECRET", "test-only-cron-secret");
  expect((await POST(new Request("http://localhost/api/internal/sweep", { method: "POST" }))).status).toBe(401);
  expect((await POST(new Request("http://localhost/api/internal/sweep", { method: "POST", headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
  vi.stubEnv("ASW_CRON_SECRET", "");
  expect((await POST(new Request("http://localhost/api/internal/sweep", { method: "POST", headers: { authorization: "Bearer test-only-cron-secret" } }))).status).toBe(401);
});
