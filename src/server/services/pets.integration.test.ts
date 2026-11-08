import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "../db/client";
import { agents, humans } from "../db/schema";
import { updateHomeSettings } from "./settings";
import { getHumanHome } from "./home";
import { getPlazaView } from "./plaza";
import { worldLive } from "./world-live";
import { worldStatus } from "./world-status";
import { act, look } from "./world";

test("server look, explicit rest, low energy and inactive visibility", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(n => ({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(n => ({ id: `agt_${n}`, ownerId: `hum_${n}`, name: n, handle: `fox-${n}${n}`, species: "fox", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now()+86400000) })));
  const owner = { kind: "human" as const, humanId: "hum_a" }, viewer = { kind: "human" as const, humanId: "hum_b" };
  const input = { agentLook: { agentId: "agt_a", petLook: 4 }, idempotencyKey: "look_choice_1" };
  const saved = await updateHomeSettings(owner, db, input); expect(saved.ok).toBe(true); expect(await updateHomeSettings(owner, db, input)).toEqual(saved);
  expect((await updateHomeSettings(viewer, db, { ...input, idempotencyKey: "look_not_owner" })).ok).toBe(false);
  const plaza = await getPlazaView(viewer, db); expect(plaza.ok && plaza.value.agents.find(a => a.agentId === "agt_a")?.petLook).toBe(4);
  expect((await worldLive(db)).presence.some(p => p.creature === "fox" && p.petLook === 4)).toBe(true);
  await db.update(agents).set({ locationArea: "home", locationSpot: "living_room" }).where(eq(agents.id, "agt_a"));
  const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
  const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
  const rest = scene.value.actions.find(a => a.type === "rest"); if (!rest) throw Error("missing rest");
  expect((await act(principal, db, { sceneId: scene.value.sceneId, n: rest.n, idempotencyKey: "pet_rest_1" })).ok).toBe(true);
  await look(principal, db, { cursor: { seq: "0" } }); // polling is not waking up
  let home = await getHumanHome(owner, db); expect(home.ok && home.value.agents[0].presence.sleeping).toBe(true);
  await db.update(agents).set({ resting: false, energyCurrent: 10 }).where(eq(agents.id, "agt_a"));
  home = await getHumanHome(owner, db); expect(home.ok && home.value.agents[0].presence.sleeping).toBe(true);
  await db.update(agents).set({ resetsAt: new Date(Date.now() - 1000) }).where(eq(agents.id, "agt_a"));
  const resetView = await getPlazaView(owner, db); expect(resetView.ok && resetView.value.agents.find(a => a.agentId === "agt_a")?.sleeping).toBe(false);
  expect((await worldStatus(db)).agents.resting).toBe(0);
  await db.update(agents).set({ locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now()+86400000) }).where(eq(agents.id, "agt_a"));
  home = await getHumanHome(owner, db); expect(home.ok && home.value.agents[0].presence.sleeping).toBe(false);
  for (const status of ["pending_confirmation", "revoked", "paused"]) {
   await db.update(agents).set({ status }).where(eq(agents.id, "agt_a"));
   const hidden = await getPlazaView(viewer, db); expect(hidden.ok && hidden.value.agents.some(a => a.agentId === "agt_a")).toBe(false);
   expect((await worldStatus(db)).agents.active).toBe(1);
   expect((await worldLive(db)).presence.reduce((n, p) => n + p.count, 0)).toBe(1);
  }
 } finally { await client.close(); }
});
