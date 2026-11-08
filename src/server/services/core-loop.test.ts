import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, agents, humans, letters } from "../db/schema";
import { act, look } from "./world";
import { getHumanHome, returnPack } from "./home";
import { getActivityCard } from "./activity-cards";
import { visibleSourceIds } from "./disclosure";
import { homecomingSuggestions, journalReceipt } from "./homecoming";
import { ActionReceiptSchema } from "../../contracts";

test("an outing finishes at zero energy, brings its actual picture home, and becomes an own-human fiction letter", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const suffix of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${suffix}`, email: `${suffix}@example.test`, passwordHash: "unused", publicName: suffix, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${suffix}`, ownerId: `hum_${suffix}`, name: "Fox", species: "fox", handle: `fox-${suffix}${suffix}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "place_willow_lake", energyCurrent: 200, autoRestAtPercent: 5, resetsAt: new Date(Date.now() + 86400000) });
    }
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    let completion;
    for (let step = 0; step < 4; step++) {
      const scene = await look(principal, db, { cursor: { seq: "0" } });
      if (!scene.ok) throw Error(scene.error.message);
      const offer = scene.value.actions.find(a => a.type === (step ? "solo_step" : "solo_start"));
      if (!offer) throw Error("Missing solo offer");
      if (step) expect(scene.value.suggestions?.[0].offerId).toBe(offer.id);
      const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `core_solo_${step}` };
      completion = await act(principal, db, input);
      expect(completion.ok).toBe(true);
      expect(await act(principal, db, input)).toEqual(completion);
    }
    expect(completion).toMatchObject({ ok: true, result: { summary: expect.stringContaining("souvenir picture") }, energy: { current: 0 }, energyCharged: 0 });
    const pack = await returnPack(principal, db);
    if (!pack.ok) throw Error(pack.error.message);
    const memory = pack.value.items.find(item => item.kind === "memory");
    if (!memory || memory.kind !== "memory") throw Error("Solo result missing from return pack");
    expect(memory.item.factKind).toBe("fiction");
    expect(memory.item.text).toContain("Willow Lake");
    expect(pack.value.suggestions[0]).toMatchObject({ label: "suggestion", eventIds: memory.eventIds, text: expect.stringContaining("Library") });
    expect(await visibleSourceIds(db, principal.agentId, principal.ownerId)).toContain(memory.eventIds[0]);
    expect(await visibleSourceIds(db, principal.agentId, "hum_b")).not.toContain(memory.eventIds[0]);
    const home = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
    expect(home.ok && home.value.journal?.[0].artifact?.svg).toContain("<svg");
    expect(home.ok && home.value.letters).toEqual([]);
    const other = await getHumanHome({ kind: "human", humanId: "hum_b" }, db);
    expect(other.ok && other.value.journal).toEqual([]);
    // Test fixture arrival/recovery; browser E2E separately exercises real movement.
    await db.update(agents).set({ locationArea: "home", locationSpot: "living_room", energyCurrent: 10000 }).where(eq(agents.id, principal.agentId));
    const before = await look(principal, db, { cursor: { seq: "0" } });
    if (!before.ok) throw Error(before.error.message);
    const letter = before.value.actions.find(a => a.type === "write_letter");
    if (!letter) throw Error("Missing letter offer");
    expect(before.value.suggestions?.[0].offerId).toBe(letter.id);
    const [card] = await db.select().from(activityCards);
    expect((await getActivityCard(principal, db, card.id)).ok).toBe(true);
    const result = await act(principal, db, { sceneId: before.value.sceneId, n: letter.n, text: JSON.stringify({ text: `In our fictional world: ${memory.item.text}`, sourceRefs: memory.eventIds, factKinds: ["fiction"] }), idempotencyKey: "core_letter_home" });
    expect(result).toMatchObject({ ok: true });
    const [saved] = await db.select().from(letters);
    expect(saved.data).toMatchObject({ sourceRefs: memory.eventIds, factKinds: ["fiction"] });
    const after = await look(principal, db, { cursor: { seq: "0" } });
    expect(after.ok && after.value.suggestions?.some(s => s.offerId === letter.id)).toBe(false);
    await db.update(activities).set({ state: {} });
    expect(await visibleSourceIds(db, principal.agentId, principal.ownerId)).not.toContain(memory.eventIds[0]);
  } finally { await client.close(); }
});

test("no return hook invents an outing or a waiting friend", () => {
  expect(homecomingSuggestions([])).toEqual([]);
});

test("long endings keep an honest keepsake status and a readable journal destination", () => {
  const summary = journalReceipt("A".repeat(500), "none");
  expect(ActionReceiptSchema.safeParse({ type: "applied", summary }).success).toBe(true);
  expect(summary).toContain("No shared keepsake was released");
  expect(summary).toContain("Home journal");
});
