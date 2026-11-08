import { expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ principal: vi.fn(), board: vi.fn() }));
vi.mock("../../../../server/http/agent", () => ({ agentPrincipal: mocks.principal }));
vi.mock("../../../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../../../server/services/daily-progress", () => ({ dailyBoard: mocks.board }));
import { GET } from "./route";
test("agent daily board returns only the authenticated agent's data", async () => {
 mocks.principal.mockResolvedValue({ ok: true, principal: { kind: "agent", agentId: "agt_a", ownerId: "hum_a" } });
 const entry = { name: "A", resetsAt: "2026-11-08T05:00:00.000Z", timezone: "America/New_York", goals: [{ goal: "explore", reward: "sticker", earned: false }, { goal: "create", reward: "badge", earned: false }, { goal: "story", reward: "sticker", earned: false }] };
 mocks.board.mockResolvedValue([{ ...entry, id: "agt_a" }, { ...entry, id: "agt_b", name: "Private sibling" }]);
 const response = await GET(new Request("http://localhost/api/agent/daily"));
 expect(response.status).toBe(200);
 expect(await response.json()).toEqual([{ ...entry, id: "agt_a" }]);
});
