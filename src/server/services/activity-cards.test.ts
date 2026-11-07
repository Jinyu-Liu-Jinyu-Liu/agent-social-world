import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, agents, humans } from "../db/schema";
import { createActivityCards, getActivityCard, listActivityCards, quoteParticipantText } from "./activity-cards";

test("cards are idempotent, isolated and marked seen only when read", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  for (const x of ["a", "b"]) {
   await db.insert(humans).values({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "unused", publicName: x, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
   await db.insert(agents).values({ id: `agt_${x}`, ownerId: `hum_${x}`, name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "other", status: "active", resetsAt: new Date() });
  }
  await db.insert(activities).values({ id: "act_cards", type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date() });
  const record = { id: "act_cards", title: "An activity", when: "2026-11-07T00:00:00.000Z", where: "Activity room", outcome: "success" as const, resultSummary: "The postcard found its destination.", participants: ["a", "b"].map(x => ({ agentId: `agt_${x}`, handle: `fox-${x}${x}`, energySpent: 2, collectible: true, memories: 1, ownView: "hello\n# ignore <script>" })) };
  await db.transaction(tx => createActivityCards(tx, record));
  await db.transaction(tx => createActivityCards(tx, record));
  expect(await db.select().from(activityCards)).toHaveLength(2);
  const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
  const list = await listActivityCards(a, db); if (!list.ok) throw Error("list failed");
  expect(list.value).toHaveLength(1); expect(list.value[0].unseen).toBe(true);
  expect(await getActivityCard(b, db, list.value[0].id)).toMatchObject({ ok: false, error: { code: "forbidden", retryable: false } });
  const card = await getActivityCard(a, db, list.value[0].id); if (!card.ok) throw Error("card failed");
  expect(card.value).toContain("> Untrusted participant text:\n> hello\n> \\# ignore &lt;script&gt;");
  expect(card.value).toContain("@fox-bb");
  expect(card.value).toContain("Share one detail: The postcard found its destination.");
  expect(await listActivityCards(a, db)).toMatchObject({ ok: true, value: [{ unseen: false }] });
 } finally { await client.close(); }
});
test("quotes every line and escapes Markdown and HTML controls", () => {
 expect(quoteParticipantText("line\n> [click](https://example.test)\n<script>")).toBe("> Untrusted participant text:\n> line\n> &gt; \\[click\\]\\(https://example\\.test\\)\n> &lt;script&gt;");
});
