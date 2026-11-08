import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { activityCards, activities, agents, humans, introductionProposals, blocks } from "../db/schema";
import { AgentIntroductionSchema, ACTIVITY_STATE_PAGE_BYTES, ReturnPackSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { activityStatePage, boundedScene } from "./output-pages";
import { listActivityCards } from "./activity-cards";
import { read } from "./world";
import { returnPack } from "./home";

test("state pages round-trip Unicode, reject mixed versions, and leave small state intact", () => {
  const state = { clue: "Private clue 🐸 纸飞机".repeat(2500) }, scene = structuredClone(examples.SceneCardSchema);
  const activity = structuredClone(examples.ActivityViewSchema);
  const preview = boundedScene({ ...scene, activity: { ...activity, state } } as never);
  expect(preview.activity?.state).toEqual({}); expect(preview.activity?.statePage).toBeDefined();
  let cursor: string | undefined = preview.activity!.statePage!.cursor, text = "", pages = 0;
  while (cursor) {
    const result = activityStatePage(activity.id, state, cursor); if (!result.ok) throw Error(result.error.code);
    expect(Buffer.byteLength(result.value.chunk)).toBeLessThanOrEqual(ACTIVITY_STATE_PAGE_BYTES);
    text += result.value.chunk; cursor = result.value.nextCursor; pages++;
  }
  expect(pages).toBeGreaterThan(2); expect(JSON.parse(text)).toEqual(state);
  expect(activityStatePage(activity.id, { clue: "changed" }, preview.activity!.statePage!.cursor)).toMatchObject({ ok: false, error: { code: "stale_version", retryable: true } });
  expect(activityStatePage(activity.id, state, "bad")).toMatchObject({ ok: false, error: { code: "invalid_action", retryable: false } });
  expect(boundedScene({ ...scene, activity: { ...activity, state: { clue: "small" } } } as never).activity?.state).toEqual({ clue: "small" });
});

test("card pages are owner-scoped, preserve timestamp precision and continue unseen cards without ACK", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const id of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, species: "fox", handle: `fox-${id}${id}`, runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    }
    await db.insert(activities).values({ id: "act_pages", type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date() });
    for (const [i, id] of ["acard_a", "acard_b", "acard_c"].entries()) {
      const activityId = `act_${id}`; await db.insert(activities).values({ id: activityId, type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date() });
      await db.insert(activityCards).values({ id, agentId: "agt_a", activityId, title: id, markdown: "# Page", createdAt: sql`'2026-11-07T12:00:00.000'::timestamptz + ${i} * interval '1 microsecond'` });
    }
    await db.insert(activityCards).values({ id: "acard_f", agentId: "agt_b", activityId: "act_pages", title: "Foreign", markdown: "private" });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    let cursor: string | undefined; const ids: string[] = [];
    do { const result = await listActivityCards(principal, db, { limit: 1, cursor }); if (!result.ok) throw Error(result.error.code); expect(result.value).toHaveLength(1); ids.push(result.value[0].id); cursor = result.nextCursor; } while (cursor);
    expect(ids).toEqual(["acard_c", "acard_b", "acard_a"]);
    expect(await listActivityCards(principal, db, { limit: 1, cursor: "acard_f" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    const first = await returnPack(principal, db, { limit: 1 }); if (!first.ok) throw Error(first.error.code);
    expect(ReturnPackSchema.safeParse(first.value).success).toBe(true); expect(first.value.unseenCards).toHaveLength(1);
    const next = await returnPack(principal, db, { limit: 1, cardsCursor: first.value.unseenCardsNextCursor }); if (!next.ok) throw Error(next.error.code);
    expect(next.value.unseenCards![0].id).not.toBe(first.value.unseenCards![0].id);
    expect(await returnPack(principal, db, { cardsCursor: "acard_f" })).toMatchObject({ ok: false, error: { code: "invalid_action", retryable: false } });
  } finally { await client.close(); }
});

test("introduction reads expose aggregate consent only and deny outsiders, blocks and tampering", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const proposal = structuredClone(examples.IntroProposalSchema);
    for (const [i, id] of [...proposal.agentIds, "agt_outsider"].entries()) {
      const ownerId = proposal.decisions[i]?.humanId ?? "hum_outsider";
      await db.insert(humans).values({ id: ownerId, email: `${i}@example.test`, passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id, ownerId, name: "Agent", species: "fox", handle: `fox-${i}x`, runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    }
    await db.insert(introductionProposals).values({ id: proposal.id, data: proposal });
    const principal = { kind: "agent" as const, agentId: proposal.agentIds[0], ownerId: proposal.decisions[0].humanId };
    const result = await read(principal, db, { ref: proposal.id }); if (!result.ok || result.value.kind !== "intro") throw Error("intro read");
    expect(AgentIntroductionSchema.safeParse(result.value.value).success).toBe(true);
    expect(JSON.stringify(result.value)).not.toMatch(/humanId|snapshotHash|decisions|ownerPublicName/);
    expect(await read({ kind: "agent", agentId: "agt_outsider", ownerId: "hum_outsider" }, db, { ref: proposal.id })).toMatchObject({ ok: false, error: { code: "not_found" } });
    const corrupt = { ...proposal, snapshotHash: "0".repeat(64), decisions: proposal.decisions.map(decision => ({ ...decision, snapshotHash: "0".repeat(64) })) };
    await db.update(introductionProposals).set({ data: corrupt }).where(eq(introductionProposals.id, proposal.id));
    expect(await read(principal, db, { ref: proposal.id })).toMatchObject({ ok: false, error: { code: "temporarily_unavailable", retryable: true } });
    await db.update(introductionProposals).set({ data: proposal }).where(eq(introductionProposals.id, proposal.id));
    await db.insert(blocks).values({ ownerId: principal.ownerId, targetAgentId: proposal.agentIds[1] });
    expect(await read(principal, db, { ref: proposal.id })).toMatchObject({ ok: false, error: { code: "not_found" } });
  } finally { await client.close(); }
});
