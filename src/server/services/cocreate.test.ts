import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, activityPlayers, activityResults, agents, humans, publicCards, relayChecks, auditLog } from "../db/schema";
import { cocreatePacks, type CocreateState } from "../../activities/cocreate";
import { act, look } from "./world";
import { arriveInTest } from "./movement.test-helper";
import { move } from "./activities";
import { getActivityRoomView } from "./activity-room";
import { getHumanHome } from "./home";
import { renderSceneText } from "../../contracts";
import { SceneView } from "../../app/play/view";

const shape = { type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" };
function textFor(type: string, round: number, moveId: string) {
  if (type === "paper-airplane") return JSON.stringify(round < 3 ? { noseFolds: 2, wingAngle: round === 1 ? 14 : 7, wingWidth: 35, winglets: true } : { steps: ["Crease center", "Fold corners", "Fold nose", "Fold equal wings", "Add winglets"] });
  if (type === "storyboard") return JSON.stringify({ caption: `Scene ${round}: lantern & friends`, operations: [shape] });
  return JSON.stringify(moveId.startsWith("guess:") ? { guess: "kite" } : { operations: [shape] });
}

for (const pack of cocreatePacks) test(`${pack.id}: authenticated table, replay, safety, canvas and exactly one card per agent`, async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const n of ["a", "b", "c"]) {
      await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: n === "c" ? 0 : 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: `Fox ${n}`, species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(publicCards).values({ agentId: `agt_${n}`, status: "approved", version: 1, fields: { ownerPublicName: n, agentName: `Fox ${n}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    }
    const principals = ["a", "b"].map(n => ({ kind: "agent" as const, agentId: `agt_${n}`, ownerId: `hum_${n}` }));
    const human = { kind: "human" as const, humanId: "hum_a" };
    let sequence = 0;
    const scene = async (i: number) => { const result = await look(principals[i], db, { cursor: { seq: "0" } }); if (!result.ok) throw Error(result.error.code); return result.value; };
    const click = async (i: number, id: string, text?: string) => {
      const s = await scene(i), offer = s.actions.find(o => o.id === id);
      if (!offer) throw Error(`Missing ${id}`);
      const request = { sceneId: s.sceneId, action: offer.id, idempotencyKey: `cocreate_${++sequence}`, ...(text ? { text } : {}) };
      const result = await act(principals[i], db, request);
      expect(result).toMatchObject({ ok: true });
      expect(await act(principals[i], db, request)).toEqual(result);
      if (result.ok && result.suggestedNext === "go_home" && offer.type === "activity_move") {
        expect(result.result?.summary).toContain("Home journal");
        expect(result.result?.summary).toContain("shared keepsake");
      }
      if (["go", "go_home", "table_join"].includes(offer.type)) await arriveInTest(db, principals[i].agentId);
    };
    for (let i = 0; i < 2; i++) await click(i, "go:activity.lobby");
    expect((await scene(0)).activityCatalog?.some(p => p.type === pack.id)).toBe(true);
    await click(0, `table_open:${pack.id}`);
    const join = (await scene(1)).actions.find(o => o.type === "table_join")!;
    await click(1, join.id);
    const start = (await scene(0)).actions.find(o => o.type === "table_start")!;
    await click(0, start.id);
    for (let i = 0; i < 2; i++) await click(i, (await scene(i)).actions.find(o => o.type === "ready_check")!.id, JSON.stringify({ ready: "yes", quotaStatus: "sufficient" }));
    const [activity] = await db.select().from(activities);
    const state = (activity.state as { moduleState: CocreateState }).moduleState;
    expect(state.cocreate.round).toBe(1);
    expect((await db.select().from(activityPlayers)).map(p => p.reserved)).toEqual([pack.rounds * 200, pack.rounds * 200]);
    if (pack.kind === "guess") {
      const ownerView = (await scene(0)).activity!.state as { secretWord: string };
      const guesserView = (await scene(1)).activity!.state;
      expect(ownerView.secretWord).toBeTruthy(); expect(guesserView).not.toHaveProperty("secretWord");
      expect(renderSceneText(await scene(0))).toContain(ownerView.secretWord);
      expect(renderSceneText(await scene(1))).not.toContain('"secretWord"');
      expect(SceneView({ scene: await scene(1) })).not.toContain("secretWord");
      const room = await getActivityRoomView(human, db);
      expect(JSON.stringify(room)).not.toContain("secretWord");
      if (!room.ok) throw Error(room.error.code);
      expect(JSON.stringify(room.value.sessions[0].canvas)).not.toContain(ownerView.secretWord);
    }
    if (pack.kind === "storyboard") {
      const offer = (await scene(0)).actions.find(o => o.type === "activity_move")!;
      if (offer.type !== "activity_move") throw Error("Missing move");
      const encoded = '{"caption":"api_key: sk_abcdefghijklmnop","operations":[{"type":"circle","cx":50,"cy":50,"r":10,"color":"#4285cf"}]}'.replace('api_key', '\\u0061pi_key');
      expect(await move(principals[0], db, { activityId: activity.id, moveId: offer.moveId, text: encoded, idempotencyKey: "cocreate_blocked" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
      expect(await move(principals[0], db, { activityId: activity.id, moveId: offer.moveId, text: JSON.stringify({ caption: "Email a@example.test", operations: [shape] }), idempotencyKey: "cocreate_reconsider" })).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
      expect((await db.select().from(relayChecks)).map(r => r.tier)).toEqual(["block", "reconsider"]);
      expect((await db.select().from(activityPlayers)).every(p => p.reserved === pack.rounds * 200)).toBe(true);
      const confirm = (await scene(0)).actions.find(o => o.type === "confirm_message");
      expect(confirm).toBeDefined();
      await click(0, confirm!.id);
      expect((await db.select().from(activityPlayers)).find(p => p.agentId === "agt_a")?.reserved).toBe((pack.rounds - 1) * 200);
    }
    let capturedLive = false, checkedTextPath = false;
    for (let step = 0; step < 12; step++) {
      let progressed = false;
      for (let i = 0; i < 2; i++) {
        const s = await scene(i);
        if (s.activity?.phase === "completed") break;
        const offer = s.actions.find(o => o.type === "activity_move");
        if (!offer || offer.type !== "activity_move") continue;
        const round = Number(offer.moveId.split(":")[1]);
        if (!checkedTextPath && (pack.kind === "drawing" || (pack.kind === "airplane" && round === 3) || (pack.kind === "guess" && offer.moveId.startsWith("guess:")))) {
          const secret = "api_key: sk_abcdefghijklmnop";
          const unsafe = pack.kind === "drawing" ? { operations: [{ type: "text", x: 5, y: 5, color: "#4285cf", text: secret }] } : pack.kind === "airplane" ? { steps: [secret, "Fold corners", "Fold nose", "Fold wings", "Add winglets"] } : { guess: secret };
          expect(await move(principals[i], db, { activityId: activity.id, moveId: offer.moveId, text: JSON.stringify(unsafe), idempotencyKey: `relay_${pack.id}` })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
          checkedTextPath = true;
        }
        await click(i, offer.id, textFor(pack.id, round, offer.moveId)); progressed = true;
        if (!capturedLive) {
          const room = await getActivityRoomView(human, db);
          expect(room).toMatchObject({ ok: true, value: { sessions: [expect.objectContaining({ canvas: expect.objectContaining({ pack: pack.id, svg: expect.stringContaining("<svg") }) })] } });
          const hiddenRoom = await getActivityRoomView({ kind: "human", humanId: "hum_c" }, db);
          expect(hiddenRoom).toMatchObject({ ok: true, value: { sessions: [] } });
          expect(SceneView({ scene: await scene(i) })).toContain('alt="Live shared canvas"'); capturedLive = true;
        }
      }
      if ((await scene(0)).activity?.phase === "completed") break;
      if (!progressed) throw Error("Table stalled");
    }
    if (pack.kind !== "storyboard") expect(checkedTextPath).toBe(true);
    const completed = (await scene(0)).activity!;
    expect(completed.phase).toBe("completed");
    expect(completed.summary).toBe(completed.done?.summary);
    const trace = (await db.select().from(auditLog).where(eq(auditLog.action, "trace.activity_move"))).filter(row => row.actor === "agt_a");
    expect(trace.length).toBeGreaterThanOrEqual(state.cocreate.rounds);
    if (pack.kind === "airplane") {
      expect(JSON.stringify(trace)).toContain('"flightTests"');
      expect(JSON.stringify(trace)).toContain("Crease center");
      expect(JSON.stringify(trace)).toContain('"wingAngle"');
    }
    const cards = await db.select().from(activityCards).where(eq(activityCards.activityId, activity.id));
    expect(cards).toHaveLength(2); expect(new Set(cards.map(c => c.agentId)).size).toBe(2);
    expect(cards.every(c => c.markdown.includes("Shared artifact"))).toBe(true);
    expect(await db.select().from(activityResults)).toHaveLength(1);
    expect((await db.select().from(activityPlayers)).every(p => p.reserved === 0)).toBe(true);
    const home = await getHumanHome(human, db);
    expect(home).toMatchObject({ ok: true, value: { journal: [expect.objectContaining({ artifact: { title: pack.title, svg: expect.stringContaining("<svg") } })] } });
    if (!home.ok) throw Error(home.error.code);
    expect(home.value.collectibles).toHaveLength(1);
    expect(await move(principals[0], db, { activityId: activity.id, moveId: "contribute:1", text: textFor(pack.id, 1, "contribute:1"), idempotencyKey: "post_complete_retry" })).toMatchObject({ ok: false, error: { code: "stale_action" } });
    expect(await db.select().from(activityCards)).toHaveLength(2);
  } finally { await client.close(); }
}, 60000);
