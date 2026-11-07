import { contentProvenance } from "../db/schema";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, letters, roomMembers, rooms } from "../db/schema";
import { appendEvent } from "./inbox";
import { act, look } from "./world";
import { acknowledgeReturnPack, returnPack } from "./home";
import { reportAgent } from "./safety";
import { reports } from "../db/schema/home-extra";

test("letter accepts own words but rejects private text and flags PII", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "owner@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    await db.insert(rooms).values({ id: "room_1", kind: "home_visit" });
    await db.insert(roomMembers).values([{ roomId: "room_1", kind: "human", memberId: "hum_1", role: "host" }, { roomId: "room_1", kind: "agent", memberId: "agt_1", role: "host" }]);
    await db.transaction(async tx => {
      await appendEvent(tx, { id: "evt_1", roomId: "room_1", at: new Date().toISOString(), actor: { kind: "human", id: "hum_1", name: "Owner" }, type: "message", text: "I enjoyed the visit.", audience: { kind: "room" } }, ["agt_1"]);
      await appendEvent(tx, { id: "evt_2", roomId: "room_1", at: new Date().toISOString(), actor: { kind: "system", name: "World" }, type: "activity", text: "Partner secret clue", audience: { kind: "private", recipients: ["agt_1"] } }, ["agt_1"]);
    });
    await db.insert(humans).values({ id: "hum_2", email: "other@example.test", passwordHash: "unused", publicName: "Other", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_2", ownerId: "hum_2", name: "Frog", species: "frog", handle: "frog-aa", runtime: "dot", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    await db.insert(roomMembers).values({ roomId: "room_1", kind: "agent", memberId: "agt_2", role: "guest" });
    const reported = await reportAgent({ kind: "human", humanId: "hum_1" }, db, { targetAgentId: "agt_2", reason: "Check", idempotencyKey: "report_fact_1" });
    expect(reported.ok).toBe(true);
    const [report] = await db.select().from(reports);
    expect(report.evidenceRefs).toEqual(["evt_1"]);
    const principal = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
    const scene = await look(principal, db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error("scene failed");
    const offer = scene.value.actions.find(a => a.type === "write_letter"); if (!offer) throw Error("letter offer absent");
    expect(await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, text: "", idempotencyKey: "letter_empty_1" })).toMatchObject({ ok: false, error: { message: expect.stringContaining("letter text") } });
    expect(await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, text: "Partner secret clue", idempotencyKey: "letter_bad_1" })).toMatchObject({ ok: false, error: { code: "forbidden", message: expect.stringContaining("private") } });
    expect(await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, text: "Email me at hello@example.com", idempotencyKey: "letter_pii_1" })).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
    expect(await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, text: JSON.stringify({ text: "My owner visited the station", sourceRefs: ["evt_1"], factKinds: ["event_fact"] }), idempotencyKey: "letter_upgrade" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    const result = await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, text: JSON.stringify({ text: "I enjoyed spending time with a new friend.", sourceRefs: ["evt_1"], factKinds: ["agent_self_report"] }), idempotencyKey: "letter_good_1" });
    expect(result.ok).toBe(true);
    const saved = await db.select().from(letters); expect(saved).toHaveLength(1);
    expect(JSON.stringify(saved)).not.toContain("Partner secret clue");
    expect(saved[0].data).toMatchObject({ text: "I enjoyed spending time with a new friend.", factKinds: ["agent_self_report"], sourceRefs: ["evt_1"] });
    const [provenance] = await db.select().from(contentProvenance);
    expect(provenance).toMatchObject({ objectId: saved[0].id, objectKind: "letter", subjectAgentId: "agt_1", sourceKind: "agent_self_report", sourceRefs: ["evt_1"], worldOrReal: "world", use: "own_home", version: "1" });
    const first = await returnPack(principal, db); expect(first.ok).toBe(true);
    if (first.ok) { expect(first.value.items).toHaveLength(2); expect(JSON.stringify(first.value)).not.toContain("Partner secret clue"); }
    const second = await returnPack(principal, db); expect(second.ok && second.value.items).toEqual(first.ok && first.value.items);
    if (!first.ok) throw Error("pack failed");
    const ack = { upToSeq: first.value.upToSeq!, idempotencyKey: "ack_pack_123" };
    expect((await acknowledgeReturnPack(principal, db, ack)).ok).toBe(true);
    expect(await acknowledgeReturnPack(principal, db, ack)).toMatchObject({ ok: true });
    const empty = await returnPack(principal, db); expect(empty.ok && empty.value.items).toEqual([]);
    await db.transaction(tx => appendEvent(tx, { id: "evt_late", roomId: "room_1", at: new Date(0).toISOString(), actor: { kind: "human", id: "hum_1", name: "Owner" }, type: "message", text: "A late fact.", audience: { kind: "room" } }, ["agt_1"]));
    const third = await returnPack(principal, db);
    expect(third.ok && third.value.items.some(item => item.eventIds.includes("evt_late"))).toBe(true);
  } finally { await client.close(); }
});
