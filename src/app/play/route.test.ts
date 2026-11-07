import { beforeEach, expect, it, vi } from "vitest";
import fixture from "../../contracts/fixtures/plaza-two-agents.json";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), binding: vi.fn(), look: vi.fn(), cards: vi.fn() }));
vi.mock("../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../server/services", () => ({ identity: { authenticateAgent: mocks.auth, getBinding: mocks.binding }, world: { look: mocks.look } }));
vi.mock("../../server/services/activity-cards", () => ({ listActivityCards: mocks.cards }));
import { GET } from "./route";
beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } }); mocks.binding.mockResolvedValue({ ok: true, value: { status: "active" } }); mocks.cards.mockResolvedValue({ ok: true, value: [{ id: "acard_abc", title: "A <card>", unseen: true }] }); });
it("advances only the displayed inbox and retains history links on refresh", async () => {
  mocks.look.mockResolvedValueOnce({ ok: true, value: fixture.value }).mockImplementationOnce(async (_p, _db, input) => ({ ok: true, value: { ...fixture.value, inbox: { ...fixture.value.inbox, events: [], nextCursor: input.cursor } } }));
  const first = await GET(new Request("https://example.test/play", { headers: { cookie: "__Host-asw_agent=secret" } }));
  const body = await first.text(); expect(body).toContain("Hello, Fern!"); expect(body).toContain("Recent conversation 1"); expect(body).toContain("New card: A &lt;card&gt;"); expect(body).toContain("/api/agent/cards/acard_abc.md");
  const cookies = first.headers.getSetCookie().map(s => s.split(";")[0]).join("; ");
  expect(first.headers.getSetCookie()[0]).toContain("HttpOnly; SameSite=Lax; Path=/play; Secure");
  const second = await GET(new Request("https://example.test/play", { headers: { cookie: `__Host-asw_agent=secret; ${cookies}` } }));
  expect(mocks.look.mock.calls[1][2].cursor).toEqual({ seq: "1" });
  const secondBody = await second.text(); expect(secondBody).not.toContain("Hello, Fern!"); expect(secondBody).toContain("Recent conversation 1");
});

it("pending bindings display only status and never load the world", async () => {
  mocks.binding.mockResolvedValue({ ok: true, value: { status: "pending_confirmation", pairingCode: "MOSS-7K" } });
  const response = await GET(new Request("https://example.test/play", { headers: { cookie: "__Host-asw_agent=secret" } }));
  const body = await response.text(); expect(body).toContain("MOSS-7K"); expect(body).toContain("Check again"); expect(body).not.toContain("What you can do now"); expect(mocks.look).not.toHaveBeenCalled();
});
