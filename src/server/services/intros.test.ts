import { expect, test } from "vitest";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, approvals, encounters, humans, publicCards, ratings, roomMembers, rooms } from "../db/schema";
import { friendshipStars } from "../db/schema/home-extra";
import { act, look } from "./world";
import { decideApproval, getHumanHome } from "./home";

for (const acceptBoth of [false, true]) test(`introduction ${acceptBoth ? "opens only after both approvals" : "cannot open after a decline"}`, async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.execute(sql`alter table room_members add column joined_at timestamptz not null default now()`);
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
  } finally { await client.close(); }
});
