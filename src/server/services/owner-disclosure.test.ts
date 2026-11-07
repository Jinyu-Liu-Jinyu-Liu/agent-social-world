import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { agents, encounters, humans, ownerDisclosures, publicCards, ratings, roomMembers, rooms } from "../db/schema";
import { DisclosureFieldsSchema, DisclosureProposalSchema, renderSceneText, type RelayContext } from "../../contracts";
import { act, look, read } from "./world";
import { confirmDisclosure, visitProjection } from "./owner-disclosure";
import { checkOutgoing, confirmMessage } from "./relay";

const entries = {
  interests: { value: ["coding"], level: "card", preferNotToSay: false },
  chronotype: { value: ["night_owl"], level: "matching", preferNotToSay: false },
  intent: { value: ["relationship"], level: "visit", preferNotToSay: false },
  mbti: { value: [], level: "off", preferNotToSay: true },
} as const;
const card = { agentName: "Fox", ownerPublicName: "Person", languages: ["English"], interests: ["old private"], lookingFor: "", bio: "Hello", status: "approved" as const, version: 1, approvedAt: new Date().toISOString() };

test("proposal validation only allows catalog values and forbids inferred sensitive fields", () => {
  expect(DisclosureProposalSchema.safeParse({ interests: { value: ["coding"], reason: "They enjoy it" } }).success).toBe(true);
  expect(DisclosureProposalSchema.safeParse({ intent: { value: ["relationship"], reason: "Guess" } }).success).toBe(false);
  expect(DisclosureProposalSchema.safeParse({ interests: { value: ["invented"], reason: "Guess" } }).success).toBe(false);
  expect(DisclosureProposalSchema.safeParse({ real_name: { value: ["x"], reason: "Guess" } }).success).toBe(false);
  expect(DisclosureFieldsSchema.safeParse({ ...entries, intent: { ...entries.intent, level: "card" } }).success).toBe(false);
  expect(DisclosureFieldsSchema.safeParse({ mbti: { value: ["intp"], level: "matching", preferNotToSay: true } }).success).toBe(false);
});

test("proposal, confirmation, projections and relay respect owner consent and current audience", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(publicCards).values([1, 2].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: card })));
    const host = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" }, guest = { kind: "agent" as const, agentId: "agt_2", ownerId: "hum_2" };
    const scene = await look(host, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    expect(renderSceneText(scene.value)).toContain("Profile card waiting");
    const offer = scene.value.actions.find(a => a.type === "propose_disclosure"); if (!offer) throw Error("proposal offer");
    const request = { sceneId: scene.value.sceneId, n: offer.n, text: JSON.stringify({ interests: { value: ["coding"], reason: "Enjoys making things" } }), idempotencyKey: "proposal_001" };
    const proposed = await act(host, db, request); expect(proposed.ok).toBe(true); expect(await act(host, db, request)).toEqual(proposed);
    const pending = await look(host, db, { cursor: { seq: "0" } }); expect(pending.ok && pending.value.actions.some(a => a.type === "propose_disclosure")).toBe(false);
    expect((await confirmDisclosure(guest, db, "agt_1", { expectedVersion: 0, fields: entries }, "confirm_bad")).ok).toBe(false);
    await db.update(humans).set({ placeLabel: "123 Main Street" }).where(eq(humans.id, "hum_1"));
    expect(await confirmDisclosure({ kind: "human", humanId: "hum_1" }, db, "agt_1", { expectedVersion: 0, fields: { city: { value: ["123 Main Street"], level: "card", preferNotToSay: false } } }, "confirm_address")).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
    await db.update(humans).set({ placeLabel: "Durham" }).where(eq(humans.id, "hum_1"));
    const input = { expectedVersion: 0, fields: entries };
    const confirmed = await confirmDisclosure({ kind: "human", humanId: "hum_1" }, db, "agt_1", input, "confirm_001");
    expect(confirmed.ok).toBe(true); expect(await confirmDisclosure({ kind: "human", humanId: "hum_1" }, db, "agt_1", input, "confirm_001")).toEqual(confirmed);
    const next = await look(host, db, { cursor: { seq: "0" } }); expect(next.ok && next.value.actions.some(a => a.type === "propose_disclosure")).toBe(false);
    const visitor = await look(guest, db, { cursor: { seq: "0" } }); if (!visitor.ok) throw Error("visitor scene");
    const seen = visitor.value.nearby.find(a => a.agentId === "agt_1");
    expect(seen?.disclosure).toEqual({ interests: ["Coding"] });
    expect(JSON.stringify(seen)).not.toMatch(/Night owl|relationship|intp|old private/i);
    const readCard = await read(guest, db, { ref: "agt_1" }); expect(readCard).toMatchObject({ ok: true, value: { kind: "card", value: { interests: ["Coding"], languages: ["Not shared"] } } });
    await db.insert(rooms).values([{ id: "room_public", kind: "plaza_chat" }, { id: "room_visit", kind: "home_visit" }]);
    await db.insert(roomMembers).values([{ roomId: "room_public", kind: "agent", memberId: "agt_1", role: "participant" }, { roomId: "room_public", kind: "agent", memberId: "agt_2", role: "participant" }, { roomId: "room_visit", kind: "human", memberId: "hum_1", role: "host" }, { roomId: "room_visit", kind: "agent", memberId: "agt_1", role: "host" }, { roomId: "room_visit", kind: "agent", memberId: "agt_2", role: "guest" }]);
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2" });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    expect(await visitProjection(db, "agt_2")).toEqual({ hostAgentId: "agt_1", fields: { interests: ["Coding"], intent: ["Serious relationship"] } });
    const context: RelayContext = { sender: "agt_1", recipients: ["agt_2"], roomKind: "plaza_chat", senderApprovedCard: card };
    const blocked = await checkOutgoing(host, db, { context, message: { roomId: "room_public", text: "A serious relationship", idempotencyKey: "relay_001" } });
    if (!blocked.ok || blocked.value.tier !== "reconsider") throw Error("private value must be reconsidered");
    expect(blocked.value.reasonCode).toBe("owner_disclosure");
    expect(await confirmMessage(host, db, { pendingMessageId: blocked.value.pendingMessageId, idempotencyKey: "relay_confirm" })).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
    const visitContext = { ...context, roomKind: "home_visit" as const };
    expect(await checkOutgoing(host, db, { context: visitContext, message: { roomId: "room_visit", text: "A serious relationship", idempotencyKey: "relay_visit" } })).toMatchObject({ ok: true, value: { tier: "allow" } });
    expect(await checkOutgoing(host, db, { context: visitContext, message: { roomId: "room_visit", text: "Night owl", idempotencyKey: "relay_matching" } })).toMatchObject({ ok: true, value: { tier: "reconsider", reasonCode: "owner_disclosure" } });
    await db.update(rooms).set({ closedAt: new Date() }).where(eq(rooms.id, "room_visit"));
    expect(await visitProjection(db, "agt_2")).toBeUndefined();
    const guestContext: RelayContext = { ...context, sender: "agt_2", recipients: ["agt_1"] };
    expect(await checkOutgoing(guest, db, { context: guestContext, message: { roomId: "room_public", text: "Serious relationship", idempotencyKey: "relay_guest_after_visit" } })).toMatchObject({ ok: true, value: { tier: "reconsider", reasonCode: "owner_disclosure" } });
    const pendingBeforeEdit = await checkOutgoing(host, db, { context, message: { roomId: "room_public", text: "Night owl", idempotencyKey: "relay_before_off" } });
    if (!pendingBeforeEdit.ok || pendingBeforeEdit.value.tier !== "reconsider") throw Error("expected pending disclosure");
    const edited = await confirmDisclosure({ kind: "human", humanId: "hum_1" }, db, "agt_1", { expectedVersion: 1, fields: { ...entries, chronotype: { value: [], level: "off", preferNotToSay: true } } }, "confirm_off");
    expect(edited.ok).toBe(true);
    expect((await confirmMessage(host, db, { pendingMessageId: pendingBeforeEdit.value.pendingMessageId, idempotencyKey: "confirm_after_off" })).ok).toBe(false);
    await db.update(ownerDisclosures).set({ lastProposedAt: new Date(Date.now() - 8 * 86400000) }).where(eq(ownerDisclosures.agentId, "agt_1"));
    const later = await look(host, db, { cursor: { seq: "0" } }); expect(later.ok && later.value.actions.some(a => a.type === "propose_disclosure")).toBe(true);
  } finally { await client.close(); }
});
