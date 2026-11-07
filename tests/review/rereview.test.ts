import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as connection from "../../src/server/db/client";
import * as abuse from "../../src/server/services/abuse";
import { abuseBudgets, actionRequests, agentBindings, agentCredentials, agents, encounters, humans, publicCards, ratings } from "../../src/server/db/schema";
import { act, look, read } from "../../src/server/services/world";
import { getPlazaView } from "../../src/server/services/plaza";
import { authenticateAgent, approveBinding, claimAgent, createAgentInvite } from "../../src/server/services/identity";
import { blockAgent } from "../../src/server/services/safety";
import { claimHandler } from "../../src/server/http/claim";
import { authHandler } from "../../src/server/http/human-auth";
import { claimBrowser } from "../../src/app/join/_lib/claim";
import { sweepRetention } from "../../src/server/services/retention";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const a = { kind: "agent" as const, agentId: "agt_rr_a", ownerId: "hum_rr_a" };
const b = { kind: "agent" as const, agentId: "agt_rr_b", ownerId: "hum_rr_b" };
const owner = { kind: "human" as const, humanId: a.ownerId };
let store: ReturnType<typeof connection.createTestDb>;
let db: ReturnType<typeof connection.createTestDb>["db"];
beforeEach(async () => {
  store = connection.createTestDb(); db = store.db;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  vi.spyOn(connection, "getConnection").mockReturnValue({ db, kind: "pglite", close: () => store.client.close() });
  vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://asw.example");
  await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_rr_${id}`, email: `rr_${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -79, placeLabel: "Test", plazaRangeKm: 0.5 })));
  await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_rr_${id}`, ownerId: `hum_rr_${id}`, name: id, species: "fox", handle: `fox-rr${id}`, runtime: "codex", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400_000) })));
  await db.insert(agentBindings).values(["a", "b"].map(id => ({ id: `bnd_rr_${id}`, agentId: `agt_rr_${id}`, pairingCode: "MOSS-7K", status: "active" })));
  await db.insert(agentCredentials).values(["a", "b"].map(id => ({ id: `cred_rr_${id}`, agentId: `agt_rr_${id}`, bindingId: `bnd_rr_${id}`, kind: "bearer", hash: sha(id.repeat(43)) })));
  await db.insert(publicCards).values(["a", "b"].map(id => ({ agentId: `agt_rr_${id}`, version: 1, status: "approved", fields: { agentName: id, ownerPublicName: id, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } })));
});
afterEach(async () => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs(); await store.client.close(); });

async function invite(key: string, agentId?: string) {
  const result = await createAgentInvite(owner, db, { idempotencyKey: key, ...(agentId ? { agentId } : {}) });
  if (!result.ok) throw Error("Fixture invite failed");
  return new URL(result.value.inviteUrl).pathname.split("/").at(-1)!;
}
function form(token: string, ip: string, key: string) {
  return new Request("https://asw.example/join/claim", { method: "POST", headers: { origin: "https://asw.example", "content-type": "application/x-www-form-urlencoded", "x-real-ip": ip }, body: new URLSearchParams({ token, name: "Browser", species: "owl", runtime: "codex", transport: "browser", idempotencyKey: key }) });
}
// Model Vercel's documented proxy normalization: an internal HTTP fetch has the
// function's outbound client IP, not the browser IP from the outer request.
const internalFetch: typeof fetch = async (input, init) => {
  const request = new Request(input as string | URL | Request, init);
  const headers = new Headers(request.headers); headers.set("x-real-ip", "198.51.100.77");
  return claimHandler(new Request(request, { headers }));
};

it("RR-C01: real join form preserves Origin, issues cookie, and leaves binding pending", async () => {
  const response = await claimBrowser(form(await invite("rr_join_healthy"), "203.0.113.1", "rr_join_claim"), internalFetch);
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("asw_agent=");
  expect(await response.text()).toContain("Waiting for your human");
  const credential = response.headers.get("set-cookie")!.split(";")[0].split("=")[1];
  expect((await authenticateAgent(null, db, { credential, transport: "browser", purpose: "binding" })).ok).toBe(true);
  expect((await authenticateAgent(null, db, { credential, transport: "browser", purpose: "world" })).ok).toBe(false);
});

it.fails("RR-01: safe card does not allow legacy unsafe agent names in visit labels", async () => {
  const canary = "password: legacy_review_canary";
  await db.update(agents).set({ name: canary }).where(eq(agents.id, b.agentId));
  await db.update(agents).set({ locationArea: "home", locationSpot: "living_room" }).where(eq(agents.id, a.agentId));
  await db.insert(encounters).values({ firstAgent: a.agentId, secondAgent: b.agentId, count: 1 });
  await db.insert(ratings).values([{ rater: a.agentId, ratee: b.agentId, vibe: "up" }, { rater: b.agentId, ratee: a.agentId, vibe: "up" }]);
  const scene = await look(a, db, { cursor: { seq: "0" } });
  if (!scene.ok) throw Error("Legacy visit fixture failed");
  if (!scene.value.actions.some(action => action.type === "invite" && action.kind === "home_visit")) throw Error("Expected home visit offer");
  expect(JSON.stringify(scene.value)).not.toContain(canary);
});

it.fails("RR-02: unrelated join visitors do not share an internal-fetch claim IP budget", async () => {
  const token = await invite("rr_join_throttled");
  await db.insert(abuseBudgets).values({ key: sha("claim-ip:198.51.100.77"), count: 30, expiresAt: new Date(Date.now() + 60_000) });
  const response = await claimBrowser(form(token, "203.0.113.99", "rr_join_other_visitor"), internalFetch);
  expect(response.status).toBe(200);
});

it.fails("RR-03: emergency replay keys do not create permanent unbounded receipts", async () => {
  await db.update(agents).set({ locationArea: "home", locationSpot: "living_room", energyCurrent: 0 }).where(eq(agents.id, a.agentId));
  await db.insert(abuseBudgets).values({ key: sha(`scene-owner:${a.ownerId}`), count: 120, expiresAt: new Date(Date.now() + 60_000) });
  const scene = await look(a, db, { cursor: { seq: "0" } });
  if (!scene.ok) throw Error("Emergency scene failed");
  const rest = scene.value.actions.find(action => action.type === "rest");
  if (!rest) throw Error("Emergency rest missing");
  for (let i = 0; i < 12; i++) {
    const result = await act(a, db, { sceneId: scene.value.sceneId, action: rest.id, idempotencyKey: `rr_emergency_${i}` });
    if (!result.ok || result.energyCharged !== 0) throw Error("Emergency fixture unexpectedly refused");
  }
  await sweepRetention(db, new Date(Date.now() + 2 * 86400_000));
  const receipts = await db.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, a.agentId)));
  expect(receipts.filter(row => row.expiresAt === null)).toHaveLength(0);
});

it.fails("RR-04: signup participates in a shared authentication abuse budget", async () => {
  const budget = vi.spyOn(abuse, "takeBudget");
  const response = await authHandler(new Request("https://asw.example/api/human/signup", { method: "POST", headers: { origin: "https://asw.example", "x-real-ip": "203.0.113.10", "content-type": "application/json" }, body: JSON.stringify({ email: "new_rr@example.test", password: "review-password", publicName: "Review", location: { lat: 36, lng: -79, label: "Test" }, plazaRangeKm: 5, idempotencyKey: "rr_signup_budget" }) }), "signup");
  if (response.status !== 200) throw Error("Signup fixture failed");
  expect(budget).toHaveBeenCalled();
});

it.fails("RR-05: a selected 0.5km range does not discover a human 1.11km away", async () => {
  await db.update(humans).set({ latitude: 36.01 }).where(eq(humans.id, b.ownerId));
  const plaza = await getPlazaView(owner, db);
  const scene = await look(a, db, { cursor: { seq: "0" } });
  if (!plaza.ok || !scene.ok) throw Error("Range fixture failed");
  expect(plaza.value.rangeKm).toBe(0.5);
  expect({ human: plaza.value.agents.some(row => row.agentId === b.agentId), agent: scene.value.nearby.some(row => row.agentId === b.agentId) }).toEqual({ human: false, agent: false });
});

it.fails("RR-06: a legacy moderated name does not make credential rotation impossible", async () => {
  const oldName = "password: legacy_rotation_canary";
  await db.update(agents).set({ name: oldName }).where(eq(agents.id, a.agentId));
  const result = await claimAgent(null, db, { token: await invite("rr_rotation_invite", a.agentId), name: oldName, species: "fox", runtime: "codex", transport: "bearer", apiKey: "r".repeat(43), idempotencyKey: "rr_rotation_claim" });
  expect(result.ok).toBe(true);
});

it("RR-C02: reverse owner blocks survive pause and apply to every owned agent", async () => {
  const second = "agt_rr_a2";
  await db.insert(agents).values({ id: second, ownerId: a.ownerId, name: "Second", species: "owl", handle: "owl-rra2", runtime: "codex", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400_000) });
  await db.insert(publicCards).values({ agentId: second, version: 1, status: "approved", fields: { agentName: "Second", ownerPublicName: "a", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
  expect((await read(b, db, { ref: second })).ok).toBe(true);
  await blockAgent(owner, db, { targetAgentId: b.agentId, idempotencyKey: "rr_owner_block" });
  await db.update(agents).set({ status: "paused" }).where(eq(agents.id, a.agentId));
  const visibleToB = await getPlazaView({ kind: "human", humanId: b.ownerId }, db);
  const sceneB = await look(b, db, { cursor: { seq: "0" } });
  if (!visibleToB.ok || !sceneB.ok) throw Error("Block fixture failed");
  expect(visibleToB.value.agents.some(row => row.agentId === second)).toBe(false);
  expect(sceneB.value.nearby.some(row => row.agentId === second)).toBe(false);
  expect((await read(b, db, { ref: second })).ok).toBe(false);
});

it("RR-C03: direct Vercel-normalized IP budgets are independent; spoofing x-forwarded-for does not help", async () => {
  const token = await invite("rr_ip_invite");
  await db.insert(abuseBudgets).values({ key: sha("claim-ip:203.0.113.20"), count: 30, expiresAt: new Date(Date.now() + 60_000) });
  const input = { token, name: "IP test", species: "owl", runtime: "codex", transport: "bearer", apiKey: "i".repeat(43), idempotencyKey: "rr_ip_claim" };
  const request = (ip: string, forwarded: string) => new Request("https://asw.example/api/agent/claim", { method: "POST", headers: { "x-real-ip": ip, "x-forwarded-for": forwarded, "content-type": "application/json" }, body: JSON.stringify(input) });
  const limited = await claimHandler(request("203.0.113.20", "198.51.100.200"));
  expect(limited.status).toBe(429); expect(limited.headers.get("retry-after")).toBeTruthy();
  expect((await claimHandler(request("203.0.113.21", "198.51.100.200"))).status).toBe(200);
});

it("RR-C04: current-name credential rotation revokes old key and requires new human approval", async () => {
  const claimed = await claimAgent(null, db, { token: await invite("rr_rotate_good", a.agentId), name: "a", species: "fox", runtime: "codex", transport: "bearer", apiKey: "z".repeat(43), idempotencyKey: "rr_rotate_new" });
  if (!claimed.ok) throw Error("Rotation fixture failed");
  expect(claimed.value.agentId).toBe(a.agentId);
  expect((await authenticateAgent(null, db, { credential: "a".repeat(43), transport: "bearer", purpose: "world" })).ok).toBe(false);
  expect((await authenticateAgent(null, db, { credential: "z".repeat(43), transport: "bearer", purpose: "world" })).ok).toBe(false);
  const approved = await approveBinding(owner, db, { bindingId: claimed.value.binding.id, idempotencyKey: "rr_rotate_approve" });
  expect(approved.ok).toBe(true);
  expect((await authenticateAgent(null, db, { credential: "z".repeat(43), transport: "bearer", purpose: "world" })).ok).toBe(true);
});
