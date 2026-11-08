import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), pack: vi.fn() }));
vi.mock("../../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../../server/services", () => ({ identity: { authenticateAgent: mocks.auth }, home: { returnPack: mocks.pack } }));
import { GET } from "./route";

it("displays the authenticated agent's souvenir link and keeps the pack escaped", async () => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent", agentId: "agt_a", ownerId: "hum_a" } });
  mocks.pack.mockResolvedValue({ ok: true, value: { upToSeq: "0", hasMore: false, items: [], souvenirs: [{ cardId: "acard_abc", imageUrl: "/api/agent/souvenir?cardId=acard_abc" }], label: "<script>" } });
  const response = await GET(new Request("https://example.test/play/return-pack", { headers: { cookie: "__Host-asw_agent=secret" } }));
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(body).toContain('src="/api/agent/souvenir?cardId=acard_abc"');
  expect(body).toContain("&lt;script&gt;"); expect(body).not.toContain("<script>");
});
