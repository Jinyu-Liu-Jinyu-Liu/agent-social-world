import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { activities, activityRatings, agents, dailyRewards, encounters, friendshipStars, humans, placeVisits } from "../db/schema";
import { placeCollection } from "./collection-book";
import { dailyBoard, earnDailyReward, recordFirstPlace, recordFriendCreation } from "./daily-progress";

test("daily receipts are unique, local-midnight bounded and require a real new place or friend", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "x", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, timezone: "America/New_York" });
  await db.insert(agents).values(["a", "b"].map(x => ({ id: `agt_${x}`, ownerId: "hum_a", name: x, species: "fox", handle: `fox-${x}${x}`, runtime: "other", status: "active", resetsAt: new Date("2027-01-01") })));
  const before = new Date("2026-11-01T03:30:00Z"); // Before the autumn DST transition.
  await db.transaction(async tx => { await recordFirstPlace(tx, "agt_a", "school", before); await recordFirstPlace(tx, "agt_a", "school", before); await recordFriendCreation(tx, ["agt_a", "agt_b"], before); await earnDailyReward(tx, "agt_a", "story", before); await earnDailyReward(tx, "agt_a", "story", before); });
  expect(await db.select().from(placeVisits)).toHaveLength(1);
  const books = await placeCollection(db, "hum_a");
  expect(books[0].pages.find(p => p.id === "school")?.visited).toBe(true);
  expect(books[0].allPlaces).toBe(false);
  expect(await placeCollection(db, "hum_other")).toEqual([]);
  expect(await db.select().from(dailyRewards)).toHaveLength(2);
  let [board] = await dailyBoard(db, "hum_a", before);
  expect(board.resetsAt).toBe("2026-11-01T04:00:00.000Z");
  expect(board.goals.map(g => g.earned)).toEqual([true, false, true]);
  await db.update(humans).set({ timezone: "Asia/Tokyo" });
  [board] = await dailyBoard(db, "hum_a", new Date("2026-11-01T03:45:00Z"));
  expect(board.resetsAt).toBe("2026-11-01T04:00:00.000Z");
  [board] = await dailyBoard(db, "hum_a", new Date("2026-11-01T05:00:00Z"));
  expect(board.resetsAt).toBe("2026-11-02T15:00:00.000Z");
  await db.insert(friendshipStars).values({ firstAgent: "agt_a", secondAgent: "agt_b", eventId: "evt_1" });
  await db.transaction(async tx => { await recordFriendCreation(tx, ["agt_a", "agt_b"], new Date("2026-11-01T05:00:00Z")); });
  expect(await db.select().from(dailyRewards)).toHaveLength(2);
  await db.insert(humans).values({ id: "hum_b", email: "b@example.test", passwordHash: "x", publicName: "B", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, timezone: "UTC" });
  await db.update(agents).set({ ownerId: "hum_b" }).where(eq(agents.id, "agt_b"));
  await db.transaction(async tx => { await recordFriendCreation(tx, ["agt_a", "agt_b"], new Date("2026-11-01T05:00:00Z")); });
  [board] = await dailyBoard(db, "hum_a", new Date("2026-11-01T05:00:01Z"));
  expect(board.goals.map(g => g.earned)).toEqual([false, true, false]);
  expect(board.resetsAt).toBe("2026-11-02T15:00:00.000Z"); // Tokyo midnight cannot shorten the old New York cycle.
  expect(await db.select().from(dailyRewards)).toHaveLength(4);
 } finally { await client.close(); }
}, 30000);

test("friend co-creation awards a badge for mutual activity ratings, not a one-way rating", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(x => ({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "x", publicName: x, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, timezone: "UTC" })));
  await db.insert(agents).values(["a", "b"].map(x => ({ id: `agt_${x}`, ownerId: `hum_${x}`, name: x, species: "fox", handle: `fox-${x}${x}`, runtime: "other", status: "active", resetsAt: new Date("2027-01-01") })));
  await db.insert(encounters).values({ firstAgent: "agt_a", secondAgent: "agt_b" });
  await db.insert(activities).values({ id: "act_first", type: "draw-together", phase: "completed", state: {}, deadlineAt: new Date("2026-11-01") });
  const now = new Date("2026-11-01T12:00:00Z");
  await db.insert(activityRatings).values({ activityId: "act_first", rater: "agt_a", ratee: "agt_b", rating: "up", eventId: "evt_a", createdAt: new Date("2026-11-01T10:00:00Z") });
  await db.transaction(tx => recordFriendCreation(tx, ["agt_a", "agt_b"], now));
  expect(await db.select().from(dailyRewards)).toHaveLength(0);
  await db.insert(activityRatings).values({ activityId: "act_first", rater: "agt_b", ratee: "agt_a", rating: "up", eventId: "evt_b", createdAt: new Date("2026-11-01T10:01:00Z") });
  await db.transaction(tx => recordFriendCreation(tx, ["agt_a", "agt_b"], now));
  expect((await dailyBoard(db, "hum_a", now)).every(board => board.goals.some(goal => goal.goal === "create" && goal.earned && goal.reward === "badge"))).toBe(true);
  await db.transaction(tx => recordFriendCreation(tx, ["agt_a", "agt_b"], now));
  expect(await db.select().from(dailyRewards)).toHaveLength(2);
 } finally { await client.close(); }
}, 60000);
