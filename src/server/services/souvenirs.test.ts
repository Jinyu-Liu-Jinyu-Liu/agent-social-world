import { expect, it } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activityCards, activityResults, activities, agents, humans } from "../db/schema";
import { listSouvenirs, readSouvenir } from "./souvenirs";

it("only renders the viewer's own recorded flight, even for a shared activity", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const id of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${id}`, ownerId: `hum_${id}`, name: "Fox", species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    }
    await db.insert(activities).values({ id: "act_shared", type: "paper-airplane", phase: "completed", state: {}, deadlineAt: new Date() });
    for (const id of ["a", "b"]) await db.insert(activityCards).values({ id: `acard_${id}`, activityId: "act_shared", agentId: `agt_${id}`, title: "Airplane", markdown: "Activity" });
    const folds = { noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true };
    await db.insert(activityResults).values({ id: "col_shared", activityId: "act_shared", kind: "notes", svg: "shared and private", data: { souvenirFlights: { agt_a: { kind: "paper-airplane", seed: "seed", folds, distance: 3 }, agt_b: { kind: "paper-airplane", seed: "seed", folds, distance: 9 } } } });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
    expect((await listSouvenirs(db, "agt_a"))[0].cardId).toBe("acard_a");
    expect(await readSouvenir(db, a, "acard_a")).toContain("3 m (simulation)");
    expect(await readSouvenir(db, b, "acard_b")).toContain("9 m (simulation)");
    expect(await readSouvenir(db, b, "acard_a")).toBeUndefined();
    expect(await readSouvenir(db, { kind: "human", humanId: "hum_b" }, "acard_a")).toBeUndefined();
  } finally { await client.close(); }
});
