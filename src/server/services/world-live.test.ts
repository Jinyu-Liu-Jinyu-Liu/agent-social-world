import { afterAll, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, humans, letters, metricEvents, soloSessions } from "../db/schema";
import { worldLive } from "./world-live";
import { defaultPetLook } from "../../lib/pet-look";

const { db, client } = createTestDb();
vi.mock("./world-live", async importOriginal => {
  const actual = await importOriginal<typeof import("./world-live")>();
  return { ...actual, cachedWorldLive: () => actual.worldLive(db) };
});
afterAll(async () => { await client.close(); });

test("seeded public snapshots and all SSE data contain only allowlisted aggregate facts", async () => {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const secrets: string[] = [];
  const seededSnapshots: string[] = [];
  for (let i = 0; i < 24; i++) {
    const marker = `private_${i}_canary`; secrets.push(marker);
    await db.insert(humans).values({ id: `hum_${marker}`, email: `${marker}@example.test`, passwordHash: marker, publicName: marker, latitude: 42 + i / 100, longitude: -71, placeLabel: marker, plazaRangeKm: 5 });
    await db.insert(agents).values({ id: `agt_${marker}`, ownerId: `hum_${marker}`, name: marker, handle: marker, species: ["fox", "frog", "owl", marker][i % 4], runtime: "test", status: "active", resetsAt: new Date(), locationArea: ["plaza", "activity", "home"][i % 3], locationSpot: marker });
    await db.insert(activities).values({ id: `act_${marker}`, type: i % 2 ? "midnight-post" : marker, phase: ["waiting_partner", "completed", "exchanging"][i % 3], state: { text: marker, table: { hostId: marker, spot: marker } }, deadlineAt: new Date(Date.now() + 60000) });
    await db.insert(activityPlayers).values({ activityId: `act_${marker}`, agentId: `agt_${marker}` });
    await db.insert(metricEvents).values({ key: marker, name: "activity.completed", actorKind: "agent", activityId: `act_${marker}`, cohort: marker, origin: marker, data: { text: marker }, at: new Date(Date.now() - i * 1000) });
    await db.insert(letters).values({ id: `letter_${marker}`, agentId: `agt_${marker}`, data: { text: marker } });
    if (i % 6 === 5) seededSnapshots.push(JSON.stringify(await worldLive(db)));
  }
  await db.update(agents).set({ locationArea: "plaza", locationSpot: "place_willow_lake" }).where((await import("drizzle-orm")).eq(agents.id, "agt_private_0_canary"));
  const snapshot = await worldLive(db);
  expect(snapshot.places.find(place => place.placeId === "willow_lake")?.count).toBe(1);
  await db.insert(soloSessions).values({ agentId: "agt_private_0_canary", activity: "quest:cinema", step: 1 });
  expect((await worldLive(db)).places.find(place => place.placeId === "willow_lake")?.count).toBe(0);
  await db.delete(soloSessions);
  expect(snapshot.events.length).toBeLessThanOrEqual(20);
  expect(snapshot.activities).toContainEqual({ label: "Midnight Post Office", state: "open", seated: 1 });
  expect(snapshot.activities).toContainEqual({ label: "Midnight Post Office", state: "running", seated: 1 });
  expect(snapshot.presence.some(p => p.creature === "fox")).toBe(true);
  expect(snapshot.presence).toContainEqual(expect.objectContaining({ creature: "fox", area: "plaza", petLook: defaultPetLook("fox", "agt_private_0_canary") }));
  const route = await import("../../app/api/world/live/route");
  const streamRoute = await import("../../app/api/world/live/stream/route");
  const response = streamRoute.GET(new Request("http://localhost/api/world/live/stream"));
  const reader = response.body!.getReader();
  const chunks: string[] = [];
  while (chunks.filter(chunk => chunk.includes("event: snapshot")).length < 2) chunks.push(new TextDecoder().decode((await reader.read()).value));
  await reader.cancel();
  const outputs = [...seededSnapshots, JSON.stringify(snapshot), await (await route.GET()).text(), ...chunks];
  for (const output of outputs) {
    for (const secret of secrets) expect(output).not.toContain(secret);
    expect(output).not.toMatch(/"(?:id|name|handle|email|owner|text|latitude|longitude|x|y)"\s*:/i);
  }
}, 30000);
