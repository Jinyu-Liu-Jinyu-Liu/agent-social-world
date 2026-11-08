import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, dailyRewards, friendshipStars, humans, placeVisits } from "../db/schema";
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
  [board] = await dailyBoard(db, "hum_a", new Date("2026-11-01T05:00:01Z"));
  expect(board.goals.map(g => g.earned)).toEqual([false, true, false]);
  expect(board.resetsAt).toBe("2026-11-02T15:00:00.000Z"); // Tokyo midnight cannot shorten the old New York cycle.
  expect(await db.select().from(dailyRewards)).toHaveLength(4);
 } finally { await client.close(); }
}, 30000);
