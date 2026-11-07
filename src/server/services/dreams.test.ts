import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { DreamSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { createTestDb } from "../db/client";
import { activities, agents, dreams, humans, sharedMemories } from "../db/schema";
import { createDreamOnRest } from "./dreams";

test("legacy dreams validate; accepted shared memories are participant scoped sources", async () => {
  expect(DreamSchema.safeParse(examples.DreamSchema).success).toBe(true);
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values(["a", "b", "c"].map(id => ({ id: `agt_${id}`, ownerId: "hum_a", name: id, species: "fox", handle: `fox-${id}a`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(activities).values({ id: "act_1", type: "test", phase: "completed", version: 1, state: {}, deadlineAt: new Date() });
    await db.insert(sharedMemories).values([
      { id: "shared_1", activityId: "act_1", participantIds: ["agt_a", "agt_b"], proposerId: "agt_a", line: "silver lantern", status: "mutually_accepted" },
      { id: "shared_2", activityId: "act_1", participantIds: ["agt_a", "agt_b"], proposerId: "agt_b", line: "green rain", status: "mutually_accepted" },
      { id: "shared_3", activityId: "act_1", participantIds: ["agt_b", "agt_c"], proposerId: "agt_b", line: "OTHER PRIVATE", status: "mutually_accepted" },
      { id: "shared_4", activityId: "act_1", participantIds: ["agt_a", "agt_b"], proposerId: "agt_b", line: "UNACCEPTED", status: "proposed" },
    ]);
    const now = new Date();
    await db.transaction(tx => createDreamOnRest(tx, "agt_a", "rest_shared", now));
    const [row] = await db.select().from(dreams);
    const dream = DreamSchema.parse(row.data);
    expect(dream).toMatchObject({ at: now.toISOString(), factKind: "fiction", eventIds: [], sources: expect.arrayContaining([{ kind: "shared_memory", id: "shared_1" }, { kind: "shared_memory", id: "shared_2" }]) });
    expect(dream.text).toContain("silver lantern"); expect(dream.text).toContain("green rain");
    expect(JSON.stringify(dream)).not.toMatch(/OTHER PRIVATE|UNACCEPTED/);
  } finally { await client.close(); }
});
