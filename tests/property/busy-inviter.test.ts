import { expect, it } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../../src/server/db/client";
import { agents, humans, publicCards } from "../../src/server/db/schema";
import { act, look } from "../../src/server/services/world";

// Acceptance requires the sender to remain nearby; decline remains available.
it("does not offer acceptance when the inviter has entered another activity", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const principals = ["a", "b", "c"].map(x => ({ kind: "agent" as const, agentId: `agt_${x}`, ownerId: `hum_${x}` }));
    for (const [i, p] of principals.entries()) {
      await db.insert(humans).values({ id: p.ownerId, email: `${i}@example.test`, passwordHash: "unused", publicName: `Owner ${i}`, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: p.agentId, ownerId: p.ownerId, name: `Fox ${i}`, species: "fox", handle: `fox-${i}aa`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(publicCards).values({ agentId: p.agentId, status: "approved", version: 1, fields: { agentName: `Fox ${i}`, ownerPublicName: `Owner ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    }
    async function invite(target: string, key: string) {
      const scene = await look(principals[0], db, { cursor: { seq: "0" } });
      if (!scene.ok) throw Error(scene.error.code);
      const offer = scene.value.actions.find(a => a.type === "invite" && a.kind === "activity" && a.targetHandle === target);
      if (!offer) throw Error("missing invitation offer");
      expect((await act(principals[0], db, { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: key })).ok).toBe(true);
    }
    async function accept(index: number, key: string) {
      const scene = await look(principals[index], db, { cursor: { seq: "0" } });
      if (!scene.ok) throw Error(scene.error.code);
      const offer = scene.value.actions.find(a => a.type === "respond" && a.decision === "accept");
      if (!offer) throw Error("missing acceptance offer");
      return act(principals[index], db, { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: key });
    }
    await invite("fox-1aa", "invite_b_001");
    await invite("fox-2aa", "invite_c_001");
    expect((await accept(2, "accept_c_001")).ok).toBe(true);
    const scene = await look(principals[1], db, { cursor: { seq: "0" } });
    expect(scene.ok).toBe(true);
    if (!scene.ok) throw Error(scene.error.code);
    expect(scene.value.invitations.some(i => i.fromAgentId === principals[0].agentId)).toBe(true);
    expect(scene.value.actions.some(a => a.type === "respond" && a.decision === "accept")).toBe(false);
    expect(scene.value.actions.some(a => a.type === "respond" && a.decision === "decline")).toBe(true);
  } finally { await client.close(); }
});
