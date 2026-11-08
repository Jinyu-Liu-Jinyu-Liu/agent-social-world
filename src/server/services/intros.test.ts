import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activityCards, agents, approvals, encounters, humans, letters, memories, ownerDisclosures, publicCards, ratings, roomMembers, rooms } from "../db/schema";
import { friendshipStars } from "../db/schema/home-extra";
import { act, look } from "./world";
import { closeHomeVisit, decideApproval, getHumanHome, returnPack, sendHumanMessage } from "./home";

test("a family sponsor proposes an introduction for a housemate without bypassing either human's consent", async () => {
 const { db, client } = createTestDb();
 try {
  const { eq } = await import("drizzle-orm");
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Owner ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
  await db.insert(agents).values([1, 2, 3].map(i => ({ id: `agt_${i}`, ownerId: i === 3 ? "hum_1" : `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(publicCards).values([1, 2, 3].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: { agentName: `Agent ${i}`, ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "approved", approvedAt: new Date().toISOString() } })));
  await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2", count: 2 });
  await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
  await db.insert(friendshipStars).values([{ firstAgent: "agt_1", secondAgent: "agt_2", eventId: "evt_1" }, { firstAgent: "agt_1", secondAgent: "agt_2", eventId: "evt_2" }]);
  const sponsor = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
  const scene = await look(sponsor, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
  const offer = scene.value.actions.find(action => action.type === "propose_intro" && action.introducedAgentId === "agt_3"); if (!offer) throw Error("family introduction missing");
  const proposed = await act(sponsor, db, { sceneId: scene.value.sceneId, n: offer.n, text: "We enjoyed meeting.", idempotencyKey: "family_intro_propose" });
  expect(proposed).toMatchObject({ ok: true, result: { type: "pending_approval" } });
  const rows = await db.select().from(approvals), first = rows.find(row => row.humanId === "hum_1")!, second = rows.find(row => row.humanId === "hum_2")!;
  const ownerHome = await getHumanHome({ kind: "human", humanId: "hum_1" }, db); if (!ownerHome.ok) throw Error(ownerHome.error.code);
  const approval = ownerHome.value.approvals.find(item => item.kind === "introduction");
  expect(approval?.kind === "introduction" && approval.proposal.agentIds).toEqual(["agt_3", "agt_2"]);
  expect(approval?.kind === "introduction" && approval.proposal.snapshot.author).toMatchObject({ kind: "agent", id: "agt_1" });
  const decision = { decision: "accept" as const, snapshotHash: first.snapshotHash! };
  expect((await decideApproval(sponsor, db, { approvalId: first.id, decision, idempotencyKey: "family_intro_agent" })).ok).toBe(false);
  expect((await decideApproval({ kind: "human", humanId: "hum_1" }, db, { approvalId: first.id, decision, idempotencyKey: "family_intro_first" })).ok).toBe(true);
  expect(await db.select().from(rooms)).toHaveLength(0);
  await db.update(agents).set({ status: "paused" }).where(eq(agents.id, sponsor.agentId));
  expect((await decideApproval({ kind: "human", humanId: "hum_2" }, db, { approvalId: second.id, decision, idempotencyKey: "family_intro_paused" })).ok).toBe(false);
  await db.update(agents).set({ status: "active" }).where(eq(agents.id, sponsor.agentId));
  expect((await decideApproval({ kind: "human", humanId: "hum_2" }, db, { approvalId: second.id, decision, idempotencyKey: "family_intro_second" })).ok).toBe(true);
  const members = await db.select().from(roomMembers);
  expect(members.filter(member => member.kind === "agent").map(member => member.memberId).sort()).toEqual(["agt_2", "agt_3"]);
 } finally { await client.close(); }
}, 30000);

for (const acceptBoth of [false, true]) test(`introduction ${acceptBoth ? "opens only after both approvals" : "cannot open after a decline"}`, async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(publicCards).values([1, 2].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: { agentName: `Agent ${i}`, ownerPublicName: `Person ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "approved", approvedAt: new Date().toISOString() } })));
    await db.insert(ownerDisclosures).values([
      { agentId: "agt_1", confirmedAt: new Date(), fields: { interests: { value: ["hiking"], level: "card", preferNotToSay: false }, intent: { value: ["friends"], level: "visit", preferNotToSay: false }, mbti: { value: ["intj"], level: "matching", preferNotToSay: false } } },
      { agentId: "agt_2", confirmedAt: new Date(), fields: { intent: { value: ["relationship"], level: "visit", preferNotToSay: false }, chronotype: { value: ["night_owl"], level: "matching", preferNotToSay: false } } },
    ]);
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2", count: 2 });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    await db.insert(friendshipStars).values([{ firstAgent: "agt_1", secondAgent: "agt_2", eventId: "evt_1" }, { firstAgent: "agt_2", secondAgent: "agt_1", eventId: "evt_1" }]);
    const host = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
    const single = await look(host, db, { cursor: { seq: "0" } });
    expect(single.ok && single.value.actions.some(action => action.type === "propose_intro")).toBe(false);
    await db.insert(friendshipStars).values({ firstAgent: "agt_1", secondAgent: "agt_2", eventId: "evt_2" });
    const scene = await look(host, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    const offer = scene.value.actions.find(a => a.type === "propose_intro"); if (!offer) throw Error("intro offer");
    expect(await act(host, db, { sceneId: scene.value.sceneId, n: offer.n, text: "My owner is INTJ.", idempotencyKey: "intro_private" })).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
    const otherPrivate = await look(host, db, { cursor: { seq: "0" } }); if (!otherPrivate.ok) throw Error("scene");
    const otherOffer = otherPrivate.value.actions.find(a => a.type === "propose_intro"); if (!otherOffer) throw Error("intro offer");
    expect(await act(host, db, { sceneId: otherPrivate.value.sceneId, n: otherOffer.n, text: "They are a Night owl.", idempotencyKey: "intro_other_private" })).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
    const fresh = await look(host, db, { cursor: { seq: "0" } }); if (!fresh.ok) throw Error("scene");
    const freshOffer = fresh.value.actions.find(a => a.type === "propose_intro"); if (!freshOffer) throw Error("intro offer");
    expect((await act(host, db, { sceneId: fresh.value.sceneId, n: freshOffer.n, text: "We enjoyed meeting.", idempotencyKey: "intro_propose" })).ok).toBe(true);
    const approvalRows = await db.select().from(approvals), a = approvalRows.find(r => r.humanId === "hum_1")!, b = approvalRows.find(r => r.humanId === "hum_2")!;
    const wrong = { approvalId: a.id, decision: { decision: "accept" as const, snapshotHash: "0".repeat(64) }, idempotencyKey: "intro_wrong_hash" };
    expect((await decideApproval({ kind: "human", humanId: "hum_1" }, db, wrong)).ok).toBe(false);
    expect((await decideApproval(host, db, wrong)).ok).toBe(false);
    const home = await getHumanHome({ kind: "human", humanId: "hum_1" }, db); expect(home.ok && home.value.approvals.some(item => item.kind === "introduction")).toBe(true);
    if (home.ok) {
      const proposal = home.value.approvals.find(item => item.kind === "introduction");
      expect(JSON.stringify(proposal)).toContain("We enjoyed meeting."); expect(JSON.stringify(proposal)).not.toContain("Person 2");
      expect(proposal?.kind === "introduction" && proposal.ownShare?.fields).toMatchObject({ interests: ["Hiking"], intent: ["Make friends"] });
      expect(JSON.stringify(proposal)).not.toContain("Serious relationship"); expect(JSON.stringify(proposal)).not.toContain("INTJ");
    }
    const hash = a.snapshotHash!;
    expect((await decideApproval({ kind: "human", humanId: "hum_1" }, db, { approvalId: a.id, decision: { decision: acceptBoth ? "accept" : "decline", snapshotHash: hash }, idempotencyKey: "intro_first" })).ok).toBe(true);
    expect(await db.select().from(rooms)).toHaveLength(0);
    if (acceptBoth) {
      const { eq } = await import("drizzle-orm");
      const [previous] = await db.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, "agt_2"));
      await db.update(ownerDisclosures).set({ fields: {} }).where(eq(ownerDisclosures.agentId, "agt_2"));
      expect(await decideApproval({ kind: "human", humanId: "hum_2" }, db, { approvalId: b.id, decision: { decision: "accept", snapshotHash: hash }, idempotencyKey: "intro_changed" })).toMatchObject({ ok: false, error: { code: "stale_version" } });
      await db.update(ownerDisclosures).set({ fields: previous.fields }).where(eq(ownerDisclosures.agentId, "agt_2"));
    }
    const second = await decideApproval({ kind: "human", humanId: "hum_2" }, db, { approvalId: b.id, decision: { decision: "accept", snapshotHash: hash }, idempotencyKey: "intro_second" });
    expect(second.ok).toBe(acceptBoth);
    expect(await db.select().from(rooms)).toHaveLength(acceptBoth ? 1 : 0);
    expect(await db.select().from(roomMembers)).toHaveLength(acceptBoth ? 4 : 0);
    if (acceptBoth) {
      const ownView = await getHumanHome({ kind: "human", humanId: "hum_1" }, db);
      if (!ownView.ok) throw Error("home");
      expect(ownView.value.activeRooms?.[0].shares).toHaveLength(2);
      expect(JSON.stringify(ownView.value.activeRooms?.[0].shares)).toContain("Serious relationship");
      expect(JSON.stringify(ownView.value.activeRooms?.[0].shares)).not.toContain("INTJ");
      expect(JSON.stringify(ownView.value.activeRooms?.[0].shares)).not.toContain("Night owl");
      const { eq } = await import("drizzle-orm");
      await db.update(ownerDisclosures).set({ fields: {} }).where(eq(ownerDisclosures.agentId, "agt_2"));
      const changed = await getHumanHome({ kind: "human", humanId: "hum_1" }, db);
      expect(changed.ok && changed.value.activeRooms?.[0].shares).toHaveLength(1);
      expect(JSON.stringify(changed)).not.toContain("Serious relationship");
      const room = (await db.select().from(rooms))[0];
      expect(await sendHumanMessage({ kind: "human", humanId: "hum_1" }, db, { roomId: room.id, text: "Hello after a profile change", idempotencyKey: "intro_stale_message" })).toMatchObject({ ok: false, error: { code: "stale_version" } });
      const staleScene = await look(host, db, { cursor: { seq: "0" } }); if (!staleScene.ok) throw Error("scene");
      const say = staleScene.value.actions.find(action => action.type === "say" && action.id.startsWith("say:room.")); if (!say) throw Error("room offer");
      expect((await act(host, db, { sceneId: staleScene.value.sceneId, n: say.n, text: "Hello after a profile change", idempotencyKey: "intro_stale_agent" })).ok).toBe(false);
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
