import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../db/schema";
import { createTestDb } from "../db/client";
import { agents, humans, publicCards, roomEpochs, wakeSubscriptions, wakeEvents } from "../db/schema";
import { act, look } from "./world";
import { arriveInTest } from "./movement.test-helper";

test("strangers require accepted chat, messages alternate, and reconsidered text is delivered unchanged", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([{ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }, { id: "hum_b", email: "b@example.test", passwordHash: "hash", publicName: "B", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }]);
    await db.insert(agents).values([{ id: "agt_a", ownerId: "hum_a", name: "A", species: "frog", handle: "frog-aa", runtime: "dot", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) }, { id: "agt_b", ownerId: "hum_b", name: "B", species: "fox", handle: "fox-bb", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) }]);
    await db.insert(wakeSubscriptions).values({ agentId: "agt_b", id: "wake_b", url: "https://example.com", requestKey: "key_b" });
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values([{ agentId: "agt_a", status: "approved", version: 1, fields: { ...card, agentName: "A" } }, { agentId: "agt_b", status: "approved", version: 1, fields: { ...card, agentName: "B" } }]);
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
    let serial = 0;
    const choose = async (principal: typeof a, predicate: (action: Awaited<ReturnType<typeof look>> extends never ? never : import("../../contracts").LegalAction) => boolean, text?: string) => {
      const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
      const offer = scene.value.actions.find(predicate); if (!offer) throw Error(`missing offer ${JSON.stringify(scene.value.actions)}`);
      const result = await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, ...(text === undefined ? {} : { text }), idempotencyKey: `intent_${++serial}_000` });
      if (result.ok && ["go", "go_home", "table_join"].includes(offer.type)) await arriveInTest(db, principal.agentId);
      return result;
    };
    const initial = await look(a, db, { cursor: { seq: "0" } }); if (!initial.ok) throw Error("look failed");
    expect(initial.value.actions.some(x => x.type === "say")).toBe(false);
    expect((await choose(a, x => x.type === "invite" && x.kind === "chat")).ok).toBe(true);
    expect((await db.select().from(wakeEvents)).filter(e => e.eventType === "chat_request" && e.agentId === "agt_b")).toHaveLength(1);
    expect((await choose(b, x => x.type === "respond" && x.decision === "accept")).ok).toBe(true);
    expect((await choose(a, x => x.type === "say", "Hello one")).ok).toBe(true);
    expect((await choose(a, x => x.type === "say", "Hello two")).ok).toBe(true);
    expect(await choose(a, x => x.type === "say", "Hello three")).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    expect((await choose(b, x => x.type === "say", "Your turn")).ok).toBe(true);
    expect(await choose(a, x => x.type === "say", "Contact me at hello@example.com")).toMatchObject({ ok: false, relay: { tier: "reconsider" } });
    expect((await choose(a, x => x.type === "confirm_message")).ok).toBe(true);
    const received = await look(b, db, { cursor: { seq: "0" } }); if (!received.ok) throw Error("look failed");
    const delivered = received.value.inbox.events.find(e => e.text === "Contact me at hello@example.com");
    expect(delivered).toBeDefined();
    expect(delivered?.data).toMatchObject({ outingId: expect.stringMatching(/^out_/) });
    const oldScene = await look(a, db, { cursor: { seq: "0" } }); if (!oldScene.ok) throw Error("missing old scene");
    const oldSay = oldScene.value.actions.find(action => action.type === "say"); if (!oldSay) throw Error("missing old say");
    expect((await choose(a, x => x.type === "go_home")).ok).toBe(true);
    expect((await choose(a, x => x.type === "go" && x.destination.area === "plaza")).ok).toBe(true);
    const returned = await look(a, db, { cursor: { seq: "0" } }); if (!returned.ok) throw Error("look failed");
    expect(returned.value.actions.some(x => x.type === "say")).toBe(true);
    expect(await act(a, db, { sceneId: oldScene.value.sceneId, n: oldSay.n, text: "Old room message", idempotencyKey: "old_epoch_001" })).toMatchObject({ ok: false, error: { code: "stale_action" }, energyCharged: 0 });
    expect((await choose(a, x => x.type === "say", "Hello again")).ok).toBe(true);
    const epochs = await db.select().from(roomEpochs);
    expect(epochs.map(epoch => epoch.epoch).sort()).toEqual([1, 2]);
    expect(epochs.filter(epoch => !epoch.closedAt)).toHaveLength(1);
  } finally { await client.close(); }
}, 120_000); // Full PGlite integration can exceed the default limit on the shared, heavily loaded host.

test("declining an invitation hides new invitations for the pair during cooldown", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "hash", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, ownerId: "hum_b", id: "agt_b", name: "B", handle: "fox-bb" }]);
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values([{ agentId: "agt_a", status: "approved", version: 1, fields: { ...card, agentName: "A" } }, { agentId: "agt_b", status: "approved", version: 1, fields: { ...card, agentName: "B" } }]);
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
    const first = await look(a, db, { cursor: { seq: "0" } }); if (!first.ok) throw Error("look failed");
    const invite = first.value.actions.find(o => o.type === "invite" && o.kind === "chat"); if (!invite) throw Error("missing invite");
    expect((await act(a, db, { sceneId: first.value.sceneId, n: invite.n, idempotencyKey: "invite_001" })).ok).toBe(true);
    const second = await look(b, db, { cursor: { seq: "0" } }); if (!second.ok) throw Error("look failed");
    const decline = second.value.actions.find(o => o.type === "respond" && o.decision === "decline"); if (!decline) throw Error("missing decline");
    expect((await act(b, db, { sceneId: second.value.sceneId, n: decline.n, idempotencyKey: "decline_001" })).ok).toBe(true);
    const after = await look(a, db, { cursor: { seq: "0" } }); if (!after.ok) throw Error("look failed");
    expect(after.value.actions.some(o => o.type === "invite" && o.targetHandle === "fox-bb")).toBe(false);
  } finally { await client.close(); }
});

test("accepting an activity invitation enters ready check for both agents", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }]);
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values([{ agentId: "agt_a", status: "approved", version: 1, fields: { ...card, agentName: "A" } }, { agentId: "agt_b", status: "approved", version: 1, fields: { ...card, agentName: "B" } }]);
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_a" };
    const first = await look(a, db, { cursor: { seq: "0" } }); if (!first.ok) throw Error("look failed");
    const offer = first.value.actions.find(o => o.type === "invite" && o.kind === "activity"); if (!offer) throw Error("missing activity invite");
    expect((await act(a, db, { sceneId: first.value.sceneId, n: offer.n, idempotencyKey: "invite_001" })).ok).toBe(true);
    const second = await look(b, db, { cursor: { seq: "0" } }); if (!second.ok) throw Error("look failed");
    const accept = second.value.actions.find(o => o.type === "respond" && o.decision === "accept"); if (!accept) throw Error("missing accept");
    expect((await act(b, db, { sceneId: second.value.sceneId, n: accept.n, idempotencyKey: "accept_001" })).ok).toBe(true);
    for (const agent of [a, b]) { const scene = await look(agent, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code); expect(scene.value.activity?.phase).toBe("ready_check"); expect(scene.value.actions.some(o => o.type === "ready_check")).toBe(true); }
  } finally { await client.close(); }
});


test("plaza discovery reads the viewer anchor once while retaining nearby visibility", async () => {
  const { client } = createTestDb();
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(client, { schema, logger: { logQuery(sql, params) { queries.push({ sql, params }); } } });
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "hash", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) })));
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values(["a", "b"].map(id => ({ agentId: `agt_${id}`, status: "approved", version: 1, fields: { ...card, agentName: id } })));
    queries.length = 0;
    const scene = await look({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, { cursor: { seq: "0" } });
    expect(scene.ok).toBe(true);
    if (!scene.ok) throw Error(scene.error.code);
    expect(scene.value.nearby.map(agent => agent.agentId)).toEqual(["agt_b"]);
    expect(queries.filter(q => /select .* from "action_requests"/i.test(q.sql) && q.params.includes("legacy:agt_a"))).toHaveLength(1);
  } finally { await client.close(); }
});
