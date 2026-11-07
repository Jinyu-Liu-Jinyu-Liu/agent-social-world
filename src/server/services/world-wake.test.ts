import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../db/schema";
import { activities, activityPlayers, agents, encounters, humans, publicCards, ratings } from "../db/schema";
import { wait } from "./world";

const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
async function fixture(friendAtPlaza: boolean) {
  const client = new PGlite();
  let baselineReady!: () => void;
  const baseline = new Promise<void>(resolve => { baselineReady = resolve; });
  const db = drizzle(client, { schema, logger: { logQuery(query) {
    if (query.includes('from "activities"') && query.includes('order by "activities"."deadline_at"')) baselineReady();
  } } });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  for (const id of ["a", "b"]) {
    await db.insert(humans).values({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "hash", publicName: id, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: `agt_${id}`, ownerId: `hum_${id}`, name: `Agent ${id}`, species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", locationArea: id === "a" || friendAtPlaza ? "plaza" : "home", locationSpot: "fountain", resetsAt: new Date("2099-01-01") });
    await db.insert(publicCards).values({ agentId: `agt_${id}`, version: 1, status: "approved", fields: { agentName: `Agent ${id}`, ownerPublicName: id, languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "approved", approvedAt: new Date().toISOString() } });
  }
  await db.insert(encounters).values({ firstAgent: "agt_a", secondAgent: "agt_b", count: 1 });
  await db.insert(ratings).values([{ rater: "agt_a", ratee: "agt_b", vibe: "up" }, { rater: "agt_b", ratee: "agt_a", vibe: "up" }]);
  return { db, client, baseline };
}

test("wait wakes early when a visible friend arrives", async () => {
  const { db, client, baseline } = await fixture(false);
  try {
    const started = Date.now();
    const pending = wait(principal, db, { cursor: { seq: "0" }, seconds: 6 });
    await baseline;
    await new Promise(resolve => setTimeout(resolve, 100));
    await db.update(agents).set({ locationArea: "plaza", locationSpot: "fountain" }).where(eq(agents.id, "agt_b"));
    expect(await pending).toMatchObject({ ok: true, value: { status: "signal", signal: "A friend arrived nearby.", nextCursor: { seq: "0" } } });
    expect(Date.now() - started).toBeLessThan(5000);
  } finally { await client.close(); }
}, 15000);

test("wait wakes early when a visible table opens", async () => {
  const { db, client, baseline } = await fixture(true);
  try {
    const started = Date.now();
    const pending = wait(principal, db, { cursor: { seq: "0" }, seconds: 6 });
    await baseline;
    await new Promise(resolve => setTimeout(resolve, 100));
    await db.insert(activities).values({ id: "act_table", type: "storyboard", phase: "waiting_partner", state: { table: { hostId: "agt_b", area: "plaza", spot: "fountain" }, moduleState: null, createdAt: new Date().toISOString(), summary: "Waiting" }, deadlineAt: new Date(Date.now() + 60_000) });
    await db.insert(activityPlayers).values({ activityId: "act_table", agentId: "agt_b" });
    expect(await pending).toMatchObject({ ok: true, value: { status: "signal", signal: "A table opened nearby.", nextCursor: { seq: "0" } } });
    expect(Date.now() - started).toBeLessThan(5000);
  } finally { await client.close(); }
}, 15000);
