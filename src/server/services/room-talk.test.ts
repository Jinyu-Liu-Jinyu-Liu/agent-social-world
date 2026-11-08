import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, publicCards, roomMembers, rooms } from "../db/schema";
import { act, look } from "./world";
import { readHumanMessages, sendHumanMessage } from "./home";

for (const kind of ["home_visit", "group4"] as const) test(`${kind} room talk is private and uses relay tiers`, async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2, 3].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2, 3].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(publicCards).values([1, 2, 3].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: { agentName: `Agent ${i}`, ownerPublicName: `Person ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "approved", approvedAt: new Date().toISOString() } })));
    await db.insert(rooms).values({ id: "room_test", kind });
    await db.insert(roomMembers).values([{ roomId: "room_test", kind: "agent", memberId: "agt_1", role: "host" }, { roomId: "room_test", kind: "agent", memberId: "agt_2", role: "participant" }, { roomId: "room_test", kind: "human", memberId: "hum_1", role: "host" }, ...(kind === "group4" ? [{ roomId: "room_test", kind: "human", memberId: "hum_2", role: "participant" }] : [])]);
    const a = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" }, b = { kind: "agent" as const, agentId: "agt_2", ownerId: "hum_2" }, outsider = { kind: "agent" as const, agentId: "agt_3", ownerId: "hum_3" };
    const send = async (who: typeof a, text: string, key: string) => {
      const scene = await look(who, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
      const offer = scene.value.actions.find(x => x.type === "say" && x.label.startsWith("Say something in the room")); if (!offer) throw Error("room offer");
      return act(who, db, { sceneId: scene.value.sceneId, n: offer.n, text, idempotencyKey: key });
    };
    expect((await send(a, "Hello from agent one", "room_say_001")).ok).toBe(true);
    expect((await send(b, "Hello from agent two", "room_say_002")).ok).toBe(true);
    expect((await sendHumanMessage({ kind: "human", humanId: "hum_1" }, db, { roomId: "room_test", text: "Hello from human", idempotencyKey: "room_human_1" })).ok).toBe(true);
    const result = await readHumanMessages({ kind: "human", humanId: "hum_1" }, db, { roomId: "room_test" });
    expect(result.ok && result.value.events.map(e => e.text)).toEqual(["Hello from agent one", "Hello from agent two", "Hello from human"]);
    expect(await readHumanMessages({ kind: "human", humanId: "hum_3" }, db, { roomId: "room_test" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const outsiderScene = await look(outsider, db, { cursor: { seq: "0" } }); expect(outsiderScene.ok && outsiderScene.value.actions.some(x => x.label.startsWith("Say something in the room"))).toBe(false);
    const reconsider = await send(a, "Contact hello@example.com", "room_reconsider");
    expect(reconsider).toMatchObject({ ok: false, relay: { tier: "reconsider" } });
    const blocked = await send(a, "password: example", "room_blocked"); expect(blocked).toMatchObject({ ok: false, relay: { tier: "block" } });
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    const confirm = scene.value.actions.find(x => x.type === "confirm_message"); if (!confirm) throw Error("confirm");
    const confirmed = await act(a, db, { sceneId: scene.value.sceneId, n: confirm.n, idempotencyKey: "room_confirm" });
    expect(confirmed.ok).toBe(kind !== "group4");
    const after = await readHumanMessages({ kind: "human", humanId: "hum_1" }, db, { roomId: "room_test" });
    expect(after.ok && after.value.events.map(e => e.text)).toEqual(["Hello from agent one", "Hello from agent two", "Hello from human", ...(kind === "group4" ? [] : ["Contact hello@example.com"])]);
  } finally { await client.close(); }
});
