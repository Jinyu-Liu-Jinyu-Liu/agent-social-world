import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activityCards, agents, approvals, encounters, humans, letters, memories, publicCards, ratings, roomMembers, rooms } from "../db/schema";
import { friendshipStars } from "../db/schema/home-extra";
import { act, look } from "./world";
import { closeHomeVisit, decideApproval, getHumanHome, returnPack } from "./home";

for (const acceptBoth of [false, true]) test(`introduction ${acceptBoth ? "opens only after both approvals" : "cannot open after a decline"}`, async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(publicCards).values([1, 2].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: { agentName: `Agent ${i}`, ownerPublicName: `Person ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "approved", approvedAt: new Date().toISOString() } })));
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2", count: 2 });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    await db.insert(friendshipStars).values([{ firstAgent: "agt_1", secondAgent: "agt_2", eventId: "evt_1" }, { firstAgent: "agt_2", secondAgent: "agt_1", eventId: "evt_1" }]);
    const host = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
    const single = await look(host, db, { cursor: { seq: "0" } });
    expect(single.ok && single.value.actions.some(action => action.type === "propose_intro")).toBe(false);
    await db.insert(friendshipStars).values({ firstAgent: "agt_1", secondAgent: "agt_2", eventId: "evt_2" });
    const scene = await look(host, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    const offer = scene.value.actions.find(a => a.type === "propose_intro"); if (!offer) throw Error("intro offer");
    expect((await act(host, db, { sceneId: scene.value.sceneId, n: offer.n, text: "We enjoyed meeting.", idempotencyKey: "intro_propose" })).ok).toBe(true);
    const approvalRows = await db.select().from(approvals), a = approvalRows.find(r => r.humanId === "hum_1")!, b = approvalRows.find(r => r.humanId === "hum_2")!;
    const wrong = { approvalId: a.id, decision: { decision: "accept" as const, snapshotHash: "0".repeat(64) }, idempotencyKey: "intro_wrong_hash" };
    expect((await decideApproval({ kind: "human", humanId: "hum_1" }, db, wrong)).ok).toBe(false);
    expect((await decideApproval(host, db, wrong)).ok).toBe(false);
    const home = await getHumanHome({ kind: "human", humanId: "hum_1" }, db); expect(home.ok && home.value.approvals.some(item => item.kind === "introduction")).toBe(true);
    if (home.ok) { const proposal = home.value.approvals.find(item => item.kind === "introduction"); expect(JSON.stringify(proposal)).not.toContain("We enjoyed meeting."); expect(JSON.stringify(proposal)).not.toContain("Person 2"); }
    const hash = a.snapshotHash!;
    expect((await decideApproval({ kind: "human", humanId: "hum_1" }, db, { approvalId: a.id, decision: { decision: acceptBoth ? "accept" : "decline", snapshotHash: hash }, idempotencyKey: "intro_first" })).ok).toBe(true);
    expect(await db.select().from(rooms)).toHaveLength(0);
    const second = await decideApproval({ kind: "human", humanId: "hum_2" }, db, { approvalId: b.id, decision: { decision: "accept", snapshotHash: hash }, idempotencyKey: "intro_second" });
    expect(second.ok).toBe(acceptBoth);
    expect(await db.select().from(rooms)).toHaveLength(acceptBoth ? 1 : 0);
    expect(await db.select().from(roomMembers)).toHaveLength(acceptBoth ? 4 : 0);
    if (acceptBoth) {
      const room = (await db.select().from(rooms))[0];
      const input = { roomId: room.id, idempotencyKey: "intro_end" };
      const closed = await closeHomeVisit({ kind: "human", humanId: "hum_2" }, db, input);
      expect(closed.ok).toBe(true);
      expect(await closeHomeVisit({ kind: "human", humanId: "hum_2" }, db, input)).toEqual(closed);
      const [cards, notes, mail] = await Promise.all([db.select().from(activityCards), db.select().from(memories), db.select().from(letters)]);
      expect(cards).toHaveLength(2); expect(notes).toHaveLength(2); expect(mail).toHaveLength(2);
      for (const i of [1, 2]) {
        const pack = await returnPack({ kind: "agent", agentId: `agt_${i}`, ownerId: `hum_${i}` }, db);
        expect(pack.ok && pack.value.items.some(item => item.kind === "memory" && item.item.text === "Your four-party meeting ended.")).toBe(true);
        expect(pack.ok && pack.value.items.some(item => item.kind === "letter" && item.item.text === "Your four-party meeting ended.")).toBe(true);
        expect(pack.ok && pack.value.unseenCards?.some(card => card.title === "Four-party meeting")).toBe(true);
      }
      expect(JSON.stringify(mail)).not.toContain("Person 1"); expect(JSON.stringify(mail)).not.toContain("Person 2");
    }
  } finally { await client.close(); }
});
