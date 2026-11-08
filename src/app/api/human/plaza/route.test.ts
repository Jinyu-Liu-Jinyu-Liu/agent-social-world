import { expect, test, vi } from "vitest";
import examples from "../../../../contracts/fixtures/examples.json";

vi.mock("../../../../server/http/human", () => ({ humanPrincipal: async () => ({ ok: true, principal: { kind: "human", humanId: "hum_a" } }) }));
vi.mock("../../../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../../../server/services/plaza", () => ({ getPlazaView: async () => ({ ok: true, value: { ...examples.PlazaViewSchema, agents: [{ ...examples.PlazaViewSchema.agents[0], location: { area: "plaza", spot: "place_willow_lake" } }] } }) }));

test("legacy Plaza responses omit location; opted-in clients receive it without caching", async () => {
  const { GET } = await import("./route");
  const legacy = await GET(new Request("http://localhost/api/human/plaza"));
  const modern = await GET(new Request("http://localhost/api/human/plaza?include=location"));
  expect(legacy.headers.get("cache-control")).toBe("no-store");
  expect((await legacy.json()).agents[0]).not.toHaveProperty("location");
  expect((await modern.json()).agents[0].location).toEqual({ area: "plaza", spot: "place_willow_lake" });
});
