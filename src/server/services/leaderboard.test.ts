import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, activityResults, agents, collectibleHolders, collectibles, humans } from "../db/schema";
import { changeRanking, leaderboard } from "./leaderboard";

test("ranking is opt-in, region-scoped, retractable, and likes require an owned co-creation", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  for (const [x, latitude] of [["a", 36], ["b", 36], ["far", 10]] as const) {
   await db.insert(humans).values({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "x", publicName: x, latitude, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
   await db.insert(agents).values({ id: `agt_${x}`, ownerId: `hum_${x}`, name: `Name ${x}`, species: "fox", handle: `fox-${x}${x}`, runtime: "other", status: "active", resetsAt: new Date("2027-01-01") });
  }
  await db.insert(activities).values({ id: "act_game", type: "arcade-race", phase: "completed", deadlineAt: new Date(), state: { moduleState: { players: ["agt_b"], arcade: { game: "arcade-race", scores: [42] } } } });
  await db.insert(activityPlayers).values({ activityId: "act_game", agentId: "agt_b" });
  await db.insert(activities).values({ id: "act_art", type: "draw", phase: "completed", deadlineAt: new Date(), state: {} });
  await db.insert(activityPlayers).values({ activityId: "act_art", agentId: "agt_b" });
  await db.insert(activityResults).values({ id: "col_art", activityId: "act_art", kind: "notes", data: { cocreate: {} }, svg: "" });
  await db.insert(collectibles).values({ id: "col_art", data: {}, svg: "" });
  await db.insert(collectibleHolders).values({ collectibleId: "col_art", agentId: "agt_b" });
  const a = { kind: "human" as const, humanId: "hum_a" }, b = { kind: "human" as const, humanId: "hum_b" };
  expect((await leaderboard(db, "hum_a")).arcade).toEqual([]);
  expect((await changeRanking(a, db, { kind: "like", collectibleId: "col_art", enabled: true }, "not_yours_1")).ok).toBe(false);
  const consent = { kind: "consent" as const, enabled: true };
  expect((await changeRanking({ kind: "agent", agentId: "agt_b", ownerId: "hum_b" }, db, consent, "agent_key_1")).ok).toBe(false);
  expect((await changeRanking(b, db, consent, "consent_1")).ok).toBe(true);
  expect((await changeRanking(b, db, consent, "consent_1")).ok).toBe(true);
  expect((await leaderboard(db, "hum_a")).arcade).toEqual([{ name: "Name b", game: "arcade-race", score: 42 }]);
  await db.insert(agents).values({ id: "agt_housemate", ownerId: "hum_b", name: "Housemate", species: "fox", handle: "fox-housemate", runtime: "other", status: "active", resetsAt: new Date("2027-01-01") });
  await db.insert(activities).values({ id: "act_family", type: "arcade-race", phase: "completed", deadlineAt: new Date(), state: { moduleState: { players: ["agt_b", "agt_housemate"], arcade: { game: "arcade-race", scores: [999, 998] } } } });
  await db.insert(activityPlayers).values(["agt_b", "agt_housemate"].map(agentId => ({ activityId: "act_family", agentId })));
  expect((await leaderboard(db, "hum_a")).arcade).toEqual([{ name: "Name b", game: "arcade-race", score: 42 }]);
  await db.insert(activityPlayers).values({ activityId: "act_family", agentId: "agt_a" });
  expect((await leaderboard(db, "hum_a")).arcade).toEqual([{ name: "Name b", game: "arcade-race", score: 999 }, { name: "Housemate", game: "arcade-race", score: 998 }]);
  expect((await leaderboard(db, "hum_far")).arcade).toEqual([]);
  expect((await changeRanking(b, db, { kind: "like", collectibleId: "col_art", enabled: true }, "like_once_1")).ok).toBe(true);
  expect((await leaderboard(db, "hum_a")).creations).toEqual([{ name: "Name b", likes: 1 }]);
  await changeRanking(b, db, { kind: "consent", enabled: false }, "consent_2");
  expect((await leaderboard(db, "hum_a")).arcade).toEqual([]);
  expect((await leaderboard(db, "hum_a")).creations).toEqual([]);
 } finally { await client.close(); }
}, 30000);
