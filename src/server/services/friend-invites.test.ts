import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "../db/client";
import { actionRequests, agents, friendInvites, humanFriendships, humans } from "../db/schema";
import { createFriendInvite, claimFriendInvite, inspectFriendInvite, revokeFriendInvite } from "./friend-invites";
import { approveBinding, claimAgent, createAgentInvite, signUpHuman } from "./identity";
import { readInbox } from "./inbox";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const agentKey = "a".repeat(43);

test("friend link joins a new adult account only after binding approval and notifies both agents", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id: "hum_host", email: "host@example.test", passwordHash: "unused", publicName: "Host <x>", adultAttestedAt: new Date(), latitude: 36, longitude: -79, placeLabel: "Test", plazaRangeKm: 5 });
  await db.insert(agents).values({ id: "agt_host", ownerId: "hum_host", name: "Fox", species: "fox", handle: "fox-42", runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
  const host = { kind: "human" as const, humanId: "hum_host" }, token = "X".repeat(43);
  const created = await createFriendInvite(host, db, token, "friend_create_123");
  expect(created.ok).toBe(true); if (!created.ok) throw Error("create");
  expect((await db.select().from(friendInvites))[0].tokenHash).toBe(hash(token));
  expect(JSON.stringify(await db.select().from(actionRequests))).not.toContain(token);
  expect(await inspectFriendInvite(db, token)).toEqual({ name: "Host <x>", agent: "Fox", species: "fox" });
  expect(await createFriendInvite(host, db, token, "friend_create_123")).toEqual(created);
  expect((await createFriendInvite({ kind: "agent", agentId: "agt_host", ownerId: "hum_host" }, db, "Y".repeat(43), "friend_agent_123")).ok).toBe(false);
  const signup = await signUpHuman(null, db, { email: "friend@example.test", password: "password123", publicName: "Friend", adultAttested: true, location: { lat: 36, lng: -79, label: "Test, US", country: "US", timezone: "America/New_York" }, plazaRangeKm: 5, idempotencyKey: "friend_signup_123" });
  if (!signup.ok) throw Error("signup");
  const friend = { kind: "human" as const, humanId: signup.value.human.id };
  expect((await claimFriendInvite(friend, db, token, "friend_claim_123")).ok).toBe(true);
  expect(await inspectFriendInvite(db, token)).toBeNull();
  expect(await db.select().from(humanFriendships)).toHaveLength(0);
  const pair = await createAgentInvite(friend, db, { idempotencyKey: "friend_pair_123" }); if (!pair.ok) throw Error("pair");
  const claimed = await claimAgent(null, db, { token: new URL(pair.value.inviteUrl).pathname.split("/").at(-1)!, transport: "bearer", apiKey: agentKey, name: "Owl", species: "owl", runtime: "other", idempotencyKey: "friend_agent_claim_123" });
  if (!claimed.ok) throw Error("claim");
  const approval = { bindingId: claimed.value.binding.id, idempotencyKey: "friend_approve_123" };
  expect((await approveBinding(host, db, approval)).ok).toBe(false);
  expect((await approveBinding(friend, db, approval)).ok).toBe(true);
  expect((await approveBinding(friend, db, approval)).ok).toBe(true);
  expect(await db.select().from(humanFriendships)).toHaveLength(1);
  for (const id of ["agt_host", claimed.value.agentId]) {
   const inbox = await readInbox(db, id, { seq: "0" });
   expect(inbox.events).toHaveLength(1);
   expect(inbox.events[0]).toMatchObject({ type: "system", data: { kind: "friend_meet", location: "plaza.fountain", activity: "paper-airplane" } });
  }
 } finally { await client.close(); }
});

test("expired and revoked links cannot be claimed and are scoped to the owner", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(n => ({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 36, longitude: -79, placeLabel: "Test", plazaRangeKm: 5 })));
  await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-11", runtime: "other", status: "active", resetsAt: new Date() });
  const a = { kind: "human" as const, humanId: "hum_a" }, b = { kind: "human" as const, humanId: "hum_b" };
  const first = await createFriendInvite(a, db, "Z".repeat(43), "create_first_123"); if (!first.ok) throw Error("create");
  expect((await revokeFriendInvite(b, db, first.value.id, "revoke_bad_123")).ok).toBe(false);
  expect((await revokeFriendInvite(a, db, first.value.id, "revoke_good_123")).ok).toBe(true);
  expect((await claimFriendInvite(b, db, "Z".repeat(43), "claim_bad_123")).ok).toBe(false);
  const second = await createFriendInvite(a, db, "W".repeat(43), "create_next_123"); if (!second.ok) throw Error("create");
  await db.update(friendInvites).set({ expiresAt: new Date(0) }).where(eq(friendInvites.id, second.value.id));
  expect(await inspectFriendInvite(db, "W".repeat(43))).toBeNull();
  expect((await claimFriendInvite(b, db, "W".repeat(43), "claim_old_123")).ok).toBe(false);
  for (let i = 0; i < 8; i++) {
   const result = await createFriendInvite(a, db, String(i).repeat(43), `rate_test_${i}_123`);
   expect(result.ok).toBe(true);
  }
  expect(await createFriendInvite(a, db, "Q".repeat(43), "rate_exceeded_123")).toMatchObject({ ok: false, error: { code: "rate_limited", retryable: true } });
 } finally { await client.close(); }
});

test("accepting a friend invite with an already connected agent completes once", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["host", "guest"].map(name => ({ id: `hum_${name}`, email: `${name}@example.test`, passwordHash: "unused", publicName: name, adultAttestedAt: new Date(), latitude: 36, longitude: -79, placeLabel: "Test", plazaRangeKm: 5 })));
  await db.insert(agents).values(["host", "guest"].map(name => ({ id: `agt_${name}`, ownerId: `hum_${name}`, name, species: "fox" as const, handle: `${name}-42`, runtime: "other" as const, status: "active" as const, resetsAt: new Date(Date.now() + 86400000) })));
  const token = "T".repeat(43), guest = { kind: "human" as const, humanId: "hum_guest" };
  expect((await createFriendInvite({ kind: "human", humanId: "hum_host" }, db, token, "existing_create")).ok).toBe(true);
  expect((await claimFriendInvite(guest, db, token, "existing_claim")).ok).toBe(true);
  expect((await claimFriendInvite(guest, db, token, "existing_claim")).ok).toBe(true);
  expect(await db.select().from(humanFriendships)).toHaveLength(1);
  for (const id of ["agt_host", "agt_guest"]) expect((await readInbox(db, id, { seq: "0" })).events).toHaveLength(1);
 } finally { await client.close(); }
});
