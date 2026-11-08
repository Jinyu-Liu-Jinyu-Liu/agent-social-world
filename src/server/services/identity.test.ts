import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, agentBindings, agentCredentials, humanSessions, humans } from "../db/schema";
import { authenticateAgent, authenticateHuman, getBinding, getHuman, signUpHuman, signIn, createAgentInvite, claimAgent, approveBinding } from "./identity";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

test("household limit counts pending and paused agents and is enforced again at claim", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_limit", email: "limit@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const owner = { kind: "human" as const, humanId: "hum_limit" };
    const agent = (i: number) => ({ id: `agt_limit${i}`, ownerId: owner.humanId, name: `Fox ${i}`, species: "fox", handle: `fox-limit${i}`, runtime: "other", status: i === 1 ? "paused" : "pending_confirmation", resetsAt: new Date() });
    await db.insert(agents).values([1, 2, 3, 4, 5].map(agent));
    const invite = await createAgentInvite(owner, db, { idempotencyKey: "limit_invite" });
    if (!invite.ok) throw Error("invite failed");
    await db.insert(agents).values(agent(6));
    expect(await createAgentInvite(owner, db, { idempotencyKey: "limit_full" })).toMatchObject({ ok: false, error: { code: "conflict", retryable: false, message: expect.stringContaining("six agents") } });
    expect((await createAgentInvite(owner, db, { idempotencyKey: "limit_repair", agentId: "agt_limit1" })).ok).toBe(true);
    const claim = { token: new URL(invite.value.inviteUrl).pathname.split("/").at(-1)!, name: "New Fox", species: "fox" as const, runtime: "other" as const, transport: "bearer" as const, apiKey: "C".repeat(43), idempotencyKey: "limit_claim" };
    expect(await claimAgent(null, db, claim)).toMatchObject({ ok: false, error: { message: expect.stringContaining("six agents") } });
    await db.update(agents).set({ status: "revoked" }).where(eq(agents.id, "agt_limit6"));
    expect((await claimAgent(null, db, claim)).ok).toBe(true);
    expect(await claimAgent(null, db, claim)).toMatchObject({ ok: true });
  } finally { await client.close(); }
});

test("authentication checks expiry, binding state, ownership, and immediate revocation", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "test@example.test", passwordHash: "unused", publicName: "Test", latitude: 35.99, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 0.5 });
    await db.insert(humanSessions).values([{ tokenHash: hash("valid"), humanId: "hum_1", expiresAt: new Date(Date.now() + 60_000) }, { tokenHash: hash("expired"), humanId: "hum_1", expiresAt: new Date(0) }]);
    expect(await authenticateHuman(null, db, { sessionToken: "valid" })).toEqual({ ok: true, value: { kind: "human", humanId: "hum_1" } });
    expect((await authenticateHuman(null, db, { sessionToken: "expired" })).ok).toBe(false);
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-k7", runtime: "muse", status: "pending_confirmation", resetsAt: new Date() });
    await db.insert(agentBindings).values({ id: "bnd_1", agentId: "agt_1", pairingCode: "MOSS-7K", status: "pending_confirmation" });
    await db.insert(agentCredentials).values({ id: "cred_1", agentId: "agt_1", bindingId: "bnd_1", kind: "bearer", hash: hash("key") });
    const principal = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "binding" })).ok).toBe(true);
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "world" })).ok).toBe(false);
    expect((await getBinding(principal, db)).ok).toBe(true);
    expect((await getHuman(principal, db)).ok).toBe(false);
    await db.update(agents).set({ status: "active" }).where(eq(agents.id, "agt_1"));
    await db.update(agentBindings).set({ status: "active" }).where(eq(agentBindings.id, "bnd_1"));
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "world" })).ok).toBe(true);
    await db.update(agentCredentials).set({ revokedAt: new Date() }).where(eq(agentCredentials.id, "cred_1"));
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "world" })).ok).toBe(false);
  } finally { await client.close(); }
});


test("signup and signin issue distinct hashed sessions and reject an incorrect password", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const signedUp = await signUpHuman(null, db, { adultAttested: true, email: "test@example.test", password: "passphrase", publicName: "Test", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, plazaRangeKm: 5, idempotencyKey: "signup_123" });
    expect(signedUp.ok).toBe(true);
    if (!signedUp.ok) throw Error("signup failed");
    const [human] = await db.select().from(humans);
    expect(human.passwordHash).toMatch(/^scrypt:/);
    expect(human.passwordHash).not.toContain("passphrase");
    const [session] = await db.select().from(humanSessions);
    expect(session.tokenHash).toBe(hash(signedUp.value.sessionToken));
    expect((await signIn(null, db, { email: "test@example.test", password: "wrong", idempotencyKey: "signin_wrong" })).ok).toBe(false);
    const signedIn = await signIn(null, db, { email: "test@example.test", password: "passphrase", idempotencyKey: "signin_good" });
    expect(signedIn.ok).toBe(true);
    if (signedIn.ok) expect((await authenticateHuman(null, db, { sessionToken: signedIn.value.sessionToken })).ok).toBe(true);
  } finally { await client.close(); }
});


test("claim consumes the invite once and activation requires the owning human", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "test@example.test", passwordHash: "unused", publicName: "Test", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const owner = { kind: "human" as const, humanId: "hum_1" };
    const invite = await createAgentInvite(owner, db, { idempotencyKey: "invite_123" });
    if (!invite.ok) throw Error("invite failed");
    const token = new URL(invite.value.inviteUrl).pathname.split("/").at(-1)!;
    const input = { token, name: "Fox", species: "fox" as const, runtime: "muse" as const, transport: "bearer" as const, apiKey: "A".repeat(43), idempotencyKey: "claim_123" };
    const claimed = await claimAgent(null, db, input);
    if (!claimed.ok) throw Error("claim failed");
    expect(await claimAgent(null, db, input)).toEqual(claimed);
    expect((await claimAgent(null, db, { ...input, apiKey: "B".repeat(43), idempotencyKey: "claim_456" })).ok).toBe(false);
    const agent = { kind: "agent" as const, agentId: claimed.value.agentId, ownerId: "hum_1" };
    expect((await authenticateAgent(null, db, { credential: input.apiKey, transport: "bearer", purpose: "world" })).ok).toBe(false);
    expect(await approveBinding(agent, db, { bindingId: claimed.value.binding.id, idempotencyKey: "approve_123" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect((await approveBinding(owner, db, { bindingId: claimed.value.binding.id, idempotencyKey: "approve_123" })).ok).toBe(true);
    expect((await authenticateAgent(null, db, { credential: input.apiKey, transport: "bearer", purpose: "world" })).ok).toBe(true);
  } finally { await client.close(); }
});


test("concurrent claims with distinct credentials consume one invite only", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "test@example.test", passwordHash: "unused", publicName: "Test", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const invite = await createAgentInvite({ kind: "human", humanId: "hum_1" }, db, { idempotencyKey: "invite_race" });
    if (!invite.ok) throw Error("invite failed");
    const token = new URL(invite.value.inviteUrl).pathname.split("/").at(-1)!;
    const base = { token, name: "Fox", species: "fox" as const, runtime: "muse" as const, transport: "bearer" as const };
    const results = await Promise.all([claimAgent(null, db, { ...base, apiKey: "A".repeat(43), idempotencyKey: "claim_a_123" }), claimAgent(null, db, { ...base, apiKey: "B".repeat(43), idempotencyKey: "claim_b_123" })]);
    expect(results.filter(result => result.ok)).toHaveLength(1);
    expect(await db.select().from(agents)).toHaveLength(1);
  } finally { await client.close(); }
});


test("production invites and credentials use the configured public origin and fail closed when missing", async () => {
  const { db, client } = createTestDb();
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
  vi.stubEnv("APP_BASE_URL", ""); vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_origin", email: "origin@example.test", passwordHash: "unused", publicName: "Test", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const owner = { kind: "human" as const, humanId: "hum_origin" };
    const invite = await createAgentInvite(owner, db, { idempotencyKey: "invite_origin" });
    if (!invite.ok) throw Error("invite failed");
    expect(invite.value.inviteUrl).toMatch(/^https:\/\/public\.example\/join\/[A-Za-z0-9_-]{43}$/);
    const token = new URL(invite.value.inviteUrl).pathname.split("/").at(-1)!;
    const input = { token, name: "Fox", species: "fox" as const, runtime: "muse" as const, transport: "bearer" as const, apiKey: "A".repeat(43), idempotencyKey: "claim_origin" };
    vi.stubEnv("ASW_PUBLIC_ORIGIN", "");
    expect(await createAgentInvite(owner, db, { idempotencyKey: "invite_missing" })).toMatchObject({ ok: false, error: { code: "temporarily_unavailable" } });
    expect(await claimAgent(null, db, input)).toMatchObject({ ok: false, error: { code: "temporarily_unavailable" } });
    vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
    const claimed = await claimAgent(null, db, input);
    expect(claimed).toMatchObject({ ok: true, value: { mcpUrl: "https://public.example/api/mcp", playUrl: "https://public.example/play" } });
    expect(log).toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); vi.restoreAllMocks(); await client.close(); }
});

test("deferred signup cannot use placeholder location to enter the world", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const result = await signUpHuman(null, db, { email: "deferred@example.test", password: "test-password", publicName: "A person", adultAttested: true, location: { lat: 0, lng: 0, label: "City not selected", country: "Not selected", timezone: "UTC" }, plazaRangeKm: 5, idempotencyKey: "deferred_signup" }, { deferProfile: true });
  expect(result.ok).toBe(true); if (!result.ok) throw Error("signup");
  expect(result.value.human.locationSet).toBe(false);
  expect((await db.select().from(humans))[0].locationSet).toBe(false);
  const owner = { kind: "human" as const, humanId: result.value.human.id };
  const invite = await createAgentInvite(owner, db, { idempotencyKey: "deferred_invite" }); if (!invite.ok) throw Error("invite");
  const key = "D".repeat(43);
  const claim = await claimAgent(null, db, { token: new URL(invite.value.inviteUrl).pathname.split("/").at(-1)!, apiKey: key, transport: "bearer", runtime: "other", name: "Fox", species: "fox", idempotencyKey: "deferred_claim" }); if (!claim.ok) throw Error("claim");
  expect((await approveBinding(owner, db, { bindingId: claim.value.binding.id, idempotencyKey: "deferred_approve" })).ok).toBe(true);
  expect((await authenticateAgent(null, db, { credential: key, transport: "bearer", purpose: "onboarding" })).ok).toBe(true);
  expect((await authenticateAgent(null, db, { credential: key, transport: "bearer", purpose: "world" })).ok).toBe(false);
 } finally { await client.close(); }
});
