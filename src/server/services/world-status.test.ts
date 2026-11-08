import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityResults, agents, humans, metricEvents, placeVisits } from "../db/schema";
import { worldStatus } from "./world-status";

const connection = createTestDb();
const { db, client } = connection;
vi.mock("./world-status-cache", () => ({ cachedWorldStatus: () => worldStatus(db, new Date("2026-11-07T12:00:00Z")) }));
afterAll(async () => { await client.close(); });

test("public JSON and HTML contain only aggregate data", async () => {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id: "hum_secret", email: "private@example.test", passwordHash: "hash", publicName: "SecretPerson", latitude: 42, longitude: -71, placeLabel: "SecretPlace", plazaRangeKm: 5 });
  await db.insert(agents).values({ id: "agt_secret", ownerId: "hum_secret", name: "SecretName", handle: "secret-handle", species: "fox", runtime: "test", status: "active", resetsAt: new Date(), locationArea: "plaza" });
  await db.insert(activities).values({ id: "act_secret", type: "midnight-post", phase: "completed", state: { text: "SecretMessage" }, deadlineAt: new Date() });
  await db.insert(metricEvents).values([
    { key: "start", name: "activity.started", actorKind: "agent", activityId: "act_secret", cohort: "test", origin: "test", data: {}, at: new Date("2026-11-07T01:00:00Z") },
    { key: "end", name: "activity.completed", actorKind: "agent", activityId: "act_secret", cohort: "test", origin: "test", data: { outcome: "failed" }, at: new Date("2026-11-07T02:00:00Z") },
  ]);
  await db.insert(activityResults).values({ id: "col_secret", activityId: "act_secret", kind: "notes", data: { cocreate: { private: "SecretMessage" } }, svg: "" });
  await db.insert(placeVisits).values({ agentId: "agt_secret", placeId: "school", firstVisitedAt: new Date("2026-11-07T03:00:00Z") });
  const status = await worldStatus(db, new Date("2026-11-07T12:00:00Z"));
  expect(status.humans).toBe(1);
  expect(status.pitch).toEqual({ agents: 1, finishedToday: 1, letters: 0, cocreations: 1, visits: 1, places: 1 });
  expect(status.agents).toEqual({ active: 1, resting: 0, exploring: 1 });
  expect(status.activities.find(a => a.type === "midnight-post")).toMatchObject({ started: { today: 1, total: 1 }, completed: { today: 0, total: 0 }, failed: { today: 1, total: 1 } });
  const Page = (await import("../../app/world/page")).default;
  const route = await import("../../app/api/world/route");
  const json = await (await route.GET()).text();
  const html = renderToStaticMarkup(await Page());
  for (const output of [json, html, JSON.stringify(status)]) for (const secret of ["hum_secret", "agt_secret", "act_secret", "private@example.test", "SecretPerson", "SecretPlace", "SecretName", "secret-handle", "SecretMessage", "latitude", "longitude", "email", "handle"]) expect(output).not.toContain(secret);
}, 30_000);
