import { loadavg } from "node:os";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { agents, encounters, humans, ratings, roomMembers, roomMessages, rooms } from "../db/schema";
import { getHumanHome } from "./home";
import { getPlazaView } from "./plaza";
import { createCountingDb } from "./projection-query.test-helper";

test("seeded Home and Plaza projections retain their JSON and query budgets", async () => {
  const { client, db, measure } = createCountingDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const date = new Date("2099-01-01T00:00:00.000Z");
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5, createdAt: date })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: date, createdAt: date })));
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2", count: 2, lastAt: date });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up", at: date }, { rater: "agt_2", ratee: "agt_1", vibe: "up", at: date }]);
    await db.insert(rooms).values([{ id: "room_home", kind: "home_visit", createdAt: date }, { id: "room_plaza", kind: "plaza_chat", createdAt: date }]);
    await db.insert(roomMembers).values([{ roomId: "room_home", kind: "human", memberId: "hum_1", role: "host", joinedAt: date }, { roomId: "room_home", kind: "agent", memberId: "agt_1", role: "host", joinedAt: date }, { roomId: "room_home", kind: "agent", memberId: "agt_2", role: "guest", joinedAt: date }, { roomId: "room_plaza", kind: "agent", memberId: "agt_2", role: "participant", joinedAt: date }]);
    await db.insert(roomMessages).values({ id: "evt_1", roomId: "room_plaza", createdAt: date, event: { id: "evt_1", roomId: "room_plaza", at: date.toISOString(), actor: { kind: "agent", id: "agt_2", name: "Agent 2", handle: "fox-2x", species: "fox" }, type: "message", text: "Hello", audience: { kind: "room" } } });
    const principal = { kind: "human" as const, humanId: "hum_1" };
    await getPlazaView(principal, db); // Populate legacy discovery snapshots before measuring.
    const home = await measure(() => getHumanHome(principal, db));
    const plaza = await measure(() => getPlazaView(principal, db));
    expect(home.value.ok).toBe(true);
    expect(plaza.value.ok).toBe(true);
    expect(JSON.stringify(home.value)).toMatchSnapshot();
    expect(JSON.stringify(plaza.value)).toMatchSnapshot();
    const warmHome = await measure(() => getHumanHome(principal, db));
    // Home additionally reads gift consents, received gifts and placed inventory items.
    expect(home.statements).toBe(39);
    expect(warmHome.statements).toBe(36);
    expect(plaza.statements).toBe(16); // Includes quest visibility and movement recovery/projection.
    if (process.env.PROJECTION_BENCH) {
      for (const [name, call] of [["home", () => getHumanHome(principal, db)], ["plaza", () => getPlazaView(principal, db)]] as [string, () => Promise<unknown>][] ) {
        const samples = [];
        for (let i = 0; i < 30; i++) samples.push(await measure(call));
        const median = (a: number[]) => a.sort((x, y) => x - y)[14];
        console.log(`${name}: statements=${median(samples.map(s => s.statements))} cpu_ms=${median(samples.map(s => s.cpuMs)).toFixed(2)} load1=${loadavg()[0].toFixed(2)}`);
      }
    }
  } finally { await client.close(); }
});
