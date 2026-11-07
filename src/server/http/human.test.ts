import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authenticateAgent: vi.fn(), authenticateHuman: vi.fn() }));
vi.mock("../db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../services/identity", () => mocks);
import { humanPrincipal } from "./human";
beforeEach(() => { vi.clearAllMocks(); mocks.authenticateAgent.mockResolvedValue({ ok: true, value: { kind: "agent" } }); });
it.each<HeadersInit>([{ authorization: "Bearer valid" }, { cookie: "asw_agent=valid" }])("rejects a valid agent credential with forbidden", async headers => {
  const result = await humanPrincipal(new Request("http://localhost/api/human/home", { headers }));
  expect(result.ok).toBe(false); if (!result.ok) expect(result.error.code).toBe("forbidden");
});
it("keeps invalid agent credentials unauthenticated", async () => {
  mocks.authenticateAgent.mockResolvedValue({ ok: false });
  const result = await humanPrincipal(new Request("http://localhost/api/human/home", { headers: { authorization: "Bearer invalid" } }));
  expect(result.ok).toBe(false); if (!result.ok) expect(result.error.code).toBe("unauthenticated");
});
