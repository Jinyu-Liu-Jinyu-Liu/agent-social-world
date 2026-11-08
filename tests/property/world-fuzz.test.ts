import { expect, test } from "vitest";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { LegalAction } from "../../src/contracts";
import { scenarios } from "../../src/activities/modules";
import { createTestDb } from "../../src/server/db/client";
import { abuseBudgets, activities, activityPlayers, agents, energyLedger, humans, outings, publicCards, roomMembers, rooms } from "../../src/server/db/schema";
import { act, look, read } from "../../src/server/services/world";
import { getHumanHome } from "../../src/server/services/home";
import { pauseAgent, resumeAgent, revokeAgent } from "../../src/server/services/identity";
import { movementDetailsFor } from "../../src/server/services/movement";
import { sweepDeadlines } from "../../src/server/services/activities";

// The normal suite uses a small sample; test:property runs 2,000 steps per seed.
const steps = Number(process.env.FUZZ_STEPS ?? 30);
const seeds = process.env.FUZZ_SEEDS?.split(",").map(Number) ?? [11, 71, 2026];
function random(seed: number) { let state = seed >>> 0; return (n: number) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor((state / 0x100000000) * n); }; }
function textFor(a: LegalAction, step: number): string | undefined {
  if (!a.needsText) return undefined;
  if (a.type === "ready_check") return JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 90 });
  if (a.type === "report_quota") return JSON.stringify({ status: "sufficient", remainingPercent: 90 });
  if (a.type === "update_card") return JSON.stringify({});
  return a.type === "say" || a.type === "activity_move" ? `fuzz message ${step}` : `fuzz text ${step}`;
}

for (const seed of seeds) test(`world fuzz seed ${seed}`, async () => {
  const pick = random(seed), { db, client } = createTestDb();
  const coverage = { actions: 0, retries: 0, pauses: 0, revokes: 0, sweeps: 0, activityScenes: 0, reservationSteps: 0, foreignRooms: 0 };
  const principals = Array.from({ length: 6 }, (_, i) => ({ kind: "agent" as const, agentId: `agt_fuzz${i}`, ownerId: `hum_fuzz${i % 3}` }));
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (let i = 0; i < 3; i++) await db.insert(humans).values({ id: `hum_fuzz${i}`, email: `fuzz${i}@example.test`, passwordHash: "unused", publicName: `Owner ${i}`, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    for (const [i, p] of principals.entries()) await db.insert(agents).values({ id: p.agentId, ownerId: p.ownerId, name: `Fox ${i}`, species: "fox", handle: `fuzz-${i}fox`, runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    for (const [i, p] of principals.entries()) await db.insert(publicCards).values({ agentId: p.agentId, status: "approved", version: 1, fields: { agentName: `Fox ${i}`, ownerPublicName: `Owner ${i % 3}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    for (let step = 0; step < steps; step++) {
      try {
        const allAgents = await db.select().from(agents);
        const p = principals[pick(principals.length)];
        const row = allAgents.find(a => a.id === p.agentId)!;
        const owner = { kind: "human" as const, humanId: p.ownerId };
        const key = `fuzz_${seed}_${step}`;
        const roll = pick(100);
        if (row.status === "paused") {
          expect((await resumeAgent(owner, db, { agentId: p.agentId, idempotencyKey: key })).ok).toBe(true);
        } else if (row.status === "active" && roll < 2) {
          coverage.pauses++;
          expect((await pauseAgent(owner, db, { agentId: p.agentId, idempotencyKey: key })).ok).toBe(true);
        } else if (row.status === "active" && roll === 2 && step > steps * 0.9 && allAgents.filter(a => a.status === "active").length > 4) {
          coverage.revokes++;
          expect((await revokeAgent(owner, db, { agentId: p.agentId, idempotencyKey: key })).ok).toBe(true);
        } else if (roll < 5) {
          coverage.sweeps++;
          // Expire real deadlines and budget windows, then invoke the production sweeper.
          await db.update(activities).set({ deadlineAt: new Date(0) }).where(sql`${activities.phase} in ('waiting_partner', 'ready_check', 'exchanging', 'writing')`);
          await db.update(outings).set({ deadlineAt: new Date(0) }).where(sql`${outings.endedAt} is null`);
          await db.update(abuseBudgets).set({ expiresAt: new Date(0) });
          await db.update(agents).set({ resetsAt: new Date(0) });
          await sweepDeadlines(db);
        } else if (row.status === "active") {
          const scene = await look(p, db, { cursor: { seq: "0" } });
          expect(scene.ok).toBe(true);
          if (!scene.ok) throw Error(scene.error.code);
          const members = await db.select().from(roomMembers).where(eq(roomMembers.memberId, p.agentId));
          const location = scene.value.you.location;
          if (location.area === "activity" && location.spot === "session") expect(members.some(m => m.kind === "agent" && m.roomId === location.roomId && !m.leftAt)).toBe(true);
          const foreignRoom = (await db.select().from(rooms)).find(r => !members.some(m => m.kind === "agent" && m.roomId === r.id));
          if (foreignRoom) { coverage.foreignRooms++; expect(await read(p, db, { ref: foreignRoom.id })).toMatchObject({ ok: false, error: { code: "forbidden" } }); }
          if (scene.value.activity) {
            coverage.activityScenes++;
            const [activity] = await db.select().from(activities).where(eq(activities.id, scene.value.activity.id));
            const state = activity.state as { moduleState?: { roles: Record<string, string>; variant: number; revealed: string[] } };
            const moduleState = state.moduleState, scenario = scenarios.find(s => s.meta.id === activity.type);
            if (moduleState && scenario) for (const [other, roleId] of Object.entries(moduleState.roles)) if (other !== p.agentId) {
              const role = scenario.roles.find(r => r.id === roleId);
              for (const secret of [...(role?.facts ?? []), ...(scenario.variants[moduleState.variant].facts[roleId] ?? [])]) if (!moduleState.revealed.some(r => r.includes(secret))) expect(JSON.stringify(scene.value)).not.toContain(secret);
            }
          }
          // Bias toward collaborative actions while retaining a random choice among offers.
          const social = scene.value.actions.filter(a => a.type === "ready_check" || a.type === "activity_move" || (a.type === "respond" && a.decision === "accept") || (a.type === "invite" && a.kind === "activity"));
          const pool = social.length && pick(4) !== 0 ? social : scene.value.actions;
          const offer = pool[pick(pool.length)];
          if (offer) {
            const text = textFor(offer, step);
            const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: key, ...(text === undefined ? {} : { text }) };
            coverage.actions++;
            const result = await act(p, db, input);
            // Wake subscriptions may legitimately be unconfigured in a local run.
            if (!result.ok && "error" in result && result.error.code === "temporarily_unavailable") {
              expect(offer.type, `offer=${offer.id}`).toBe("wake_subscribe");
              expect(result.error).toMatchObject({ retryable: true, message: "Wake-ups are not available yet." });
            }
            if (pick(5) === 0) {
              coverage.retries++;
              const movementBefore = (await movementDetailsFor(db, [p.agentId])).get(p.agentId);
              const before = await db.select().from(agents).where(eq(agents.id, p.agentId));
              const ledgerBefore = await db.select().from(energyLedger);
              expect(await act(p, db, input)).toEqual(result);
              const after = await db.select().from(agents).where(eq(agents.id, p.agentId));
              const { locationArea: beforeArea, locationSpot: beforeSpot, homeRoom: beforeRoom, ...beforeStable } = before[0];
              const { locationArea: afterArea, locationSpot: afterSpot, homeRoom: afterRoom, ...afterStable } = after[0];
              expect(afterStable).toEqual(beforeStable);
              if (beforeArea !== afterArea || beforeSpot !== afterSpot || beforeRoom !== afterRoom) {
                expect(movementBefore).toBeDefined();
                expect(Date.now()).toBeGreaterThanOrEqual(Date.parse(movementBefore!.movement.endsAt));
                expect({ area: afterArea, spot: afterSpot }).toEqual({ area: movementBefore!.destination.area, spot: movementBefore!.destination.spot });
              }
              expect(await db.select().from(energyLedger)).toEqual(ledgerBefore);
            }
          }
        }
        const players = await db.select().from(activityPlayers);
        if (players.some(p => p.reserved > 0)) coverage.reservationSteps++;
        const ledger = await db.select().from(energyLedger);
        const activeRows = await db.select().from(activities);
        for (const a of await db.select().from(agents)) {
          expect(a.energyCurrent).toBeGreaterThanOrEqual(0);
          expect(a.energyReserved).toBeGreaterThanOrEqual(0);
          expect(a.energyCurrent + a.energyReserved).toBeLessThanOrEqual(a.energyMax);
          expect(a.energyReserved).toBe(players.filter(p => p.agentId === a.id).reduce((sum, p) => sum + p.reserved, 0));
        }
        for (const player of players) {
          const entries = ledger.filter(e => e.agentId === player.agentId && e.ref === player.activityId);
          const reserves = entries.filter(e => e.reason === "activity_reserve");
          const spends = entries.filter(e => e.reason === "activity_spend_reserved");
          const releases = entries.filter(e => ["activity_release", "activity_cancelled", "activity_completed"].includes(e.reason));
          expect(reserves.length).toBeLessThanOrEqual(1);
          expect(releases.length).toBeLessThanOrEqual(1);
          expect(reserves.reduce((n, e) => n - e.delta, 0)).toBe(player.reserved - spends.reduce((n, e) => n + e.delta, 0) + releases.reduce((n, e) => n + e.delta, 0));
          if (["completed", "cancelled", "expired"].includes(activeRows.find(a => a.id === player.activityId)!.phase)) expect(player.reserved).toBe(0);
        }
        const home = await getHumanHome(owner, db);
        if (home.ok) {
          // Unique sentinels distinguish message bodies from ordinary projection text.
          const messages = await db.execute<{ body: string }>(sql`select event->>'text' as body from room_messages where event->>'text' like 'fuzz message %'`);
          for (const { body } of messages.rows) expect(JSON.stringify(home.value)).not.toContain(body);
        } else expect(home.error.code).not.toBe("temporarily_unavailable");
      } catch (error) { throw new Error(`seed=${seed} step=${step}`, { cause: error }); }
    }
    console.info(`fuzz seed=${seed} steps=${steps} coverage=${JSON.stringify(coverage)}`);
  } finally { await client.close(); }
}, 1_800_000);
