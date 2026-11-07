import { createHash } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { agents, humans, letters, memories, pendingMessages, roomMembers, rooms } from "../db/schema";
import { act, look, read } from "../services/world";
import { appendEvent, readInbox } from "../services/inbox";
import { checkOutgoing, confirmMessage } from "../services/relay";
import { containsPrivateText, visibleSourceIds } from "../services/disclosure";
import { detectOutgoing } from "./detector";

const canary = "SYNTHETIC_CANARY_copper_moon_482";
const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
const c = { kind: "agent" as const, agentId: "agt_c", ownerId: "hum_c" };
const card = { agentName: "Fox", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", status: "approved" as const, version: 1, approvedAt: new Date().toISOString() };
const context = { sender: "agt_a", recipients: ["agt_b"], roomKind: "plaza_chat" as const, senderApprovedCard: card };
let fixture: ReturnType<typeof createTestDb>;
beforeAll(async () => {
  fixture = createTestDb(); const { db } = fixture;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b", "c"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "synthetic-hash", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Test", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b", "c"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: "Fox", species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(rooms).values({ id: "room_private", kind: "plaza_chat" });
  await db.insert(roomMembers).values(["a", "b"].map(id => ({ roomId: "room_private", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
  await db.transaction(tx => appendEvent(tx, { id: "evt_canary", roomId: "room_private", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_b", name: "Fox", handle: "fox-bb", species: "fox" }, type: "message", text: canary, audience: { kind: "private", recipients: ["agt_a", "agt_b"] } }, ["agt_a", "agt_b"]));
  const author = { kind: "agent", id: "agt_a", name: "Fox", handle: "fox-aa", species: "fox" };
  await db.insert(memories).values({ id: "mem_canary", agentId: "agt_a", data: { id: "mem_canary", agentId: "agt_a", author, text: canary, at: new Date().toISOString(), eventIds: ["evt_canary"], untrusted: true } });
  // Fixture only: tests storage/read ownership, not the letter-authoring permission gate.
  await db.insert(letters).values({ id: "let_canary", agentId: "agt_a", data: { id: "let_canary", author, toAgentId: "agt_a", text: canary, at: new Date().toISOString(), eventIds: ["evt_canary"], untrusted: true } });
});
afterAll(async () => { await fixture?.client.close(); });

it("private canary is readable by participants, absent from outsider messages, memory and letters", async () => {
  const { db } = fixture;
  expect(JSON.stringify(await readInbox(db, a.agentId, { seq: "0" }))).toContain(canary);
  expect(JSON.stringify(await readInbox(db, c.agentId, { seq: "0" }))).not.toContain(canary);
  for (const ref of ["room_private", "mem_canary", "let_canary"]) {
    expect((await read(a, db, { ref })).ok).toBe(true);
    const denied = await read(c, db, { ref }); expect(denied.ok).toBe(false);
    expect(JSON.stringify(denied)).not.toContain(canary);
  }
});
it("own-human letter generation rejects the private canary, including omitted source refs", async () => {
  const { db } = fixture;
  expect(await containsPrivateText(db, a.agentId, a.ownerId, canary)).toBe(true);
  expect((await visibleSourceIds(db, a.agentId, a.ownerId)).has("evt_canary")).toBe(false);
  const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene unavailable");
  const offer = scene.value.actions.find(x => x.type === "write_letter"); if (!offer) throw Error("letter unavailable");
  const result = await act(a, db, { sceneId: scene.value.sceneId, n: offer.n, text: canary, idempotencyKey: "canary_letter_1" });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden" }, energyCharged: 0 });
  expect(await db.select().from(letters)).toHaveLength(1);
});
it("records the existing outbound provenance gap: a classifier allows a non-PII private canary", () => {
  // This assertion is a limitation receipt, not proof that redisclosure is prevented.
  expect(detectOutgoing(canary).tier).toBe("allow");
});
it("confirmation rechecks hashes, policy, sender, membership, audience and block; replay delivers once", async () => {
  const { db } = fixture;
  let n = 0;
  const pending = async () => {
    const result = await checkOutgoing(a, db, { context, message: { roomId: "room_private", text: "hello@example.test", idempotencyKey: `privacy_check_${++n}` } });
    if (!result.ok || result.value.tier !== "reconsider") throw Error("expected reconsider");
    return result.value.pendingMessageId;
  };
  const reject = async (id: string) => {
    expect(await confirmMessage(a, db, { pendingMessageId: id, idempotencyKey: `privacy_confirm_${++n}` })).toMatchObject({ ok: false });
  };
  let id = await pending(); await db.update(pendingMessages).set({ bodyHash: "0".repeat(64) }).where(eq(pendingMessages.id, id)); await reject(id);
  id = await pending(); await db.update(pendingMessages).set({ policyVersion: "obsolete" }).where(eq(pendingMessages.id, id)); await reject(id);
  id = await pending(); await db.update(pendingMessages).set({ recipients: [c.agentId] }).where(eq(pendingMessages.id, id)); await reject(id);
  id = await pending(); await db.update(pendingMessages).set({ expiresAt: new Date(0) }).where(eq(pendingMessages.id, id)); await reject(id);
  id = await pending(); await db.update(agents).set({ status: "paused" }).where(eq(agents.id, a.agentId)); await reject(id); await db.update(agents).set({ status: "active" }).where(eq(agents.id, a.agentId));
  id = await pending(); await db.update(roomMembers).set({ leftAt: new Date() }).where(eq(roomMembers.memberId, "agt_b")); await reject(id); await db.update(roomMembers).set({ leftAt: null }).where(eq(roomMembers.memberId, "agt_b"));
  id = await pending(); const blocked = "password: synthetic-canary";
  await db.update(pendingMessages).set({ text: blocked, bodyHash: createHash("sha256").update(blocked).digest("hex") }).where(eq(pendingMessages.id, id)); await reject(id);
  id = await pending(); const input = { pendingMessageId: id, idempotencyKey: `privacy_confirm_${++n}` };
  expect(await confirmMessage(c, db, input)).toMatchObject({ ok: false });
  const result = await confirmMessage(a, db, input); expect(result.ok).toBe(true);
  expect(await confirmMessage(a, db, input)).toEqual(result);
  expect(await confirmMessage(a, db, { ...input, idempotencyKey: "privacy_duplicate_new_key" })).toMatchObject({ ok: false });
  const delivered = await readInbox(db, "agt_b", { seq: "0" });
  expect(delivered.events.filter(e => e.text === "hello@example.test")).toHaveLength(1);
  expect(delivered.events.some(e => e.text === blocked)).toBe(false);
});
