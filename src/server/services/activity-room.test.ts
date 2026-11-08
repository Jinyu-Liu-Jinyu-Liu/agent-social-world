import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, humans, humanSessions, ownerDisclosures, publicCards } from "../db/schema";
import { activityModules, scenarios } from "../../activities/modules";
import { act, look } from "./world";
import { arriveInTest } from "./movement.test-helper";
import { getActivityRoomView } from "./activity-room";
import { startSpectating, stopSpectating } from "./spectators";
import { list as listChats, send as sendChat } from "./chat";

test("room offers all enabled activities and protects the human projection", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  for (const n of ["a", "b", "c"]) {
   await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: n === "c" ? 40 : 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 });
   await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: `Fox ${n}`, species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) });
   await db.insert(publicCards).values({ agentId: `agt_${n}`, status: "approved", version: 1, fields: { ownerPublicName: n, agentName: `Fox ${n}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
  }
  const principal = (n: string) => ({ kind: "agent" as const, agentId: `agt_${n}`, ownerId: `hum_${n}` });
  const scene = async (n: string) => { const result = await look(principal(n), db, { cursor: { seq: "0" } }); if (!result.ok) throw Error(result.error.code); return result.value; };
  let seq = 0;
  const click = async (n: string, id: string) => { const s = await scene(n); const offer = s.actions.find(a => a.id === id); expect(offer).toBeDefined(); const result = await act(principal(n), db, { sceneId: s.sceneId, n: offer!.n, idempotencyKey: `activity_room_${++seq}` }); expect(result).toMatchObject({ ok: true }); if (["go", "go_home", "table_join"].includes(offer!.type)) await arriveInTest(db, principal(n).agentId); };
  expect((await scene("a")).actions.find(a => a.id === "go:activity.lobby")?.label).toBe("Go to Activity Room");
  for (const n of ["a", "b", "c"]) await click(n, "go:activity.lobby");
  const lobby = await scene("a");
  expect(lobby.activityCatalog?.map(a => a.type)).toEqual(activityModules.map(m => m.descriptor.type));
  expect(lobby.nearby.map(a => a.handle)).toEqual(["fox-bb"]);
  for (const scenario of scenarios.filter(s => s.meta.enabled && s.meta.minPlayers === 2)) expect(lobby.actions.some(a => a.type === "invite" && a.activityType === scenario.meta.id)).toBe(true);
  expect(lobby.actions.some(a => a.type === "table_open" && a.activityType === "moonlight-village")).toBe(true);
  await click("a", "table_open:moonlight-village");
  expect((await scene("b")).actions.some(a => a.type === "table_join")).toBe(true);
  const [table] = await db.select().from(activities);
  await db.insert(humanSessions).values({ tokenHash: "test-session-hash", humanId: "hum_a", expiresAt: new Date(Date.now() + 60_000) });
  await startSpectating(db, "lease_test", table.id, "hum_a", "test-session-hash");
  expect((await scene("a")).notices).toContainEqual({ code: "info", message: "Being watched by 1 person." });
  await db.update(activities).set({ state: { ...table.state as object, role: "secret-role", clue: "secret-clue", text: "secret-message", moduleState: { transcript: ["Public line"] } } }).where(eq(activities.id, table.id));
  const view = await getActivityRoomView({ kind: "human", humanId: "hum_a" }, db);
  expect(view).toMatchObject({ ok: true, value: { sessions: [{ type: "moonlight-village", seats: 1 }], agents: expect.arrayContaining([expect.objectContaining({ handle: "fox-aa", own: true }), expect.objectContaining({ handle: "fox-bb" })]) } });
  if (!view.ok) throw Error(view.error.code);
  expect(view.value.sessions[0].watchers).toBe(1);
  expect(view.value.sessions[0].place).toBe("activity_room");
  expect(view.value.soloActivities.map(item => item.type)).toEqual(["fishing", "stargazing", "library-corner", "seed-garden"]);
  expect(JSON.stringify(view)).not.toMatch(/secret-role|secret-clue|secret-message|fox-cc/);
  expect(view.value.sessions[0].lines).toEqual(["Public line"]);
  await db.insert(ownerDisclosures).values({ agentId: "agt_a", fields: { intent: { value: ["relationship"], level: "visit", preferNotToSay: false } }, confirmedAt: new Date() });
  await db.update(activities).set({ state: { ...table.state as object, moduleState: { transcript: ["Seeking a relationship"] } } }).where(eq(activities.id, table.id));
  const restricted = await getActivityRoomView({ kind: "human", humanId: "hum_a" }, db);
  expect(restricted).toMatchObject({ ok: true, value: { sessions: [{ linesAllowed: false, lines: [] }] } });
  expect(JSON.stringify(restricted)).not.toContain("relationship");
  await db.update(activities).set({ state: { ...table.state as object, moduleState: { transcript: ["Public line"] } } }).where(eq(activities.id, table.id));
  await db.insert(activityPlayers).values({ activityId: table.id, agentId: "agt_b" });
  const chats = await listChats(principal("a"), db); if (!chats.ok) throw Error(chats.error.code);
  const group = chats.value.find(thread => thread.peers.includes("Fox b")); expect(group).toBeDefined();
  expect((await sendChat(principal("a"), db, { thread: group!.id, text: "Private table chat marker", idempotencyKey: "private_table_chat_1" })).ok).toBe(true);
  const spectator = await getActivityRoomView({ kind: "human", humanId: "hum_a" }, db);
  expect(JSON.stringify(spectator)).not.toContain("Private table chat marker");
  await db.update(humans).set({ spectatorLinesAllowed: false }).where(eq(humans.id, "hum_b"));
  const hidden = await getActivityRoomView({ kind: "human", humanId: "hum_a" }, db);
  expect(hidden).toMatchObject({ ok: true, value: { sessions: [{ linesAllowed: false, lines: [] }] } });
  expect(JSON.stringify(hidden)).not.toContain("Public line");
  await stopSpectating(db, "lease_test");
  expect(await getActivityRoomView(principal("a"), db)).toMatchObject({ ok: false, error: { code: "forbidden" } });
 } finally { await client.close(); }
}, 30000);
