import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, activityResults, agents, humans, publicCards } from "../db/schema";
import { act, look } from "./world";
import { arriveInTest } from "./movement.test-helper";
import { getActivityRoomView } from "./activity-room";
import { getHumanHome } from "./home";
import { CocreatePreviewSchema, renderSceneText } from "../../contracts";
import { SceneView } from "../../app/play/view";

for (const type of ["arcade-race", "arcade-stars"]) test(`${type} plays through real table, cards and gallery`, async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const n of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: `Player ${n}`, species: n === "a" ? "frog" : "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(publicCards).values({ agentId: `agt_${n}`, status: "approved", version: 1, fields: { ownerPublicName: n, agentName: `Player ${n}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    }
    const principals = ["a", "b"].map(n => ({ kind: "agent" as const, agentId: `agt_${n}`, ownerId: `hum_${n}` }));
    let sequence = 0;
    const scene = async (i: number) => { const r = await look(principals[i], db, { cursor: { seq: "0" } }); if (!r.ok) throw Error(r.error.code); return r.value; };
    const click = async (i: number, id: string, text?: string) => {
      const s = await scene(i), offer = s.actions.find(o => o.id === id); if (!offer) throw Error(`Missing ${id}`);
      const request = { sceneId: s.sceneId, action: id, idempotencyKey: `arcade_${++sequence}`, ...(text ? { text } : {}) };
      const result = await act(principals[i], db, request); expect(result).toMatchObject({ ok: true }); expect(await act(principals[i], db, request)).toEqual(result);
      if (["go", "go_home", "table_join"].includes(offer.type)) await arriveInTest(db, principals[i].agentId);
    };
    for (let i = 0; i < 2; i++) await click(i, "go:activity.lobby");
    await click(0, `table_open:${type}`);
    await click(1, (await scene(1)).actions.find(o => o.type === "table_join")!.id);
    await click(0, (await scene(0)).actions.find(o => o.type === "table_start")!.id);
    for (let i = 0; i < 2; i++) await click(i, (await scene(i)).actions.find(o => o.type === "ready_check")!.id, '{"ready":"yes","quotaStatus":"sufficient"}');
    for (let round = 1; round <= 2; round++) {
      for (let i = 0; i < 2; i++) await click(i, (await scene(i)).actions.find(o => o.type === "activity_move")!.id, JSON.stringify({ choice: i + 1, setting: 2 }));
      if (round === 1) {
        const current = await scene(0);
        expect(renderSceneText(current)).toContain("Arcade round:");
        expect(SceneView({ scene: current })).toContain('alt="Arcade round replay"');
        const room = await getActivityRoomView({ kind: "human", humanId: "hum_a" }, db);
        if (!room.ok) throw Error(room.error.code);
        expect(CocreatePreviewSchema.safeParse(room.value.sessions[0].canvas).success).toBe(true);
        expect(room.value.sessions[0].canvas?.svg).toContain("data:image/png;base64,");
      }
    }
    const completed = await scene(0); expect(completed.activity?.phase).toBe("completed");
    const [activity] = await db.select().from(activities);
    expect(await db.select().from(activityCards).where(eq(activityCards.activityId, activity.id))).toHaveLength(2);
    expect(await db.select().from(activityResults)).toHaveLength(1);
    const home = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
    if (!home.ok) throw Error(home.error.code);
    expect(home.value.collectibles).toHaveLength(1);
  } finally { await client.close(); }
}, 30000);
