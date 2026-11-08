import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { agents, agentBindings, agentCredentials, approvals, humans, ownerDisclosures, publicCards } from "../db/schema";
import { submitOnboardingDraft, OnboardingDraftSchema } from "./onboarding-draft";
import { authenticateAgent, approveBinding } from "./identity";
import { getPlazaView } from "./plaza";
import { discoveryAnchors } from "./discovery";
import { approveOnboarding } from "./onboarding-approval";

const draft = { card: { agentName: "Fox", ownerPublicName: "Person", languages: ["English"], interests: ["coding"], bio: "Hello", lookingFor: "Friends", status: "draft" as const, version: 1, approvedAt: null }, disclosure: { interests: { value: ["coding"], reason: "Enjoys coding" }, chronotype: { value: ["night_owl"], reason: "Said so" } }, idempotencyKey: "draft_test_001" };
test("first drafts stay private until the owner atomically approves both cards", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values([{ id: "hum_1", email: "1@example.test", passwordHash: "unused", publicName: "Person", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }, { id: "hum_2", email: "2@example.test", passwordHash: "unused", publicName: "Other", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }]);
  await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-1x", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
  const agent = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" }, owner = { kind: "human" as const, humanId: "hum_1" };
  expect(OnboardingDraftSchema.safeParse({ ...draft, disclosure: { intent: { value: ["relationship"], reason: "Guess" } } }).success).toBe(false);
  const saved = await submitOnboardingDraft(agent, db, draft); expect(saved.ok).toBe(true); expect(await submitOnboardingDraft(agent, db, draft)).toEqual(saved);
  expect((await db.select().from(publicCards))[0].status).toBe("draft"); expect((await db.select().from(ownerDisclosures))[0].confirmedAt).toBeNull();
  const approval = (await db.select().from(approvals))[0];
  const input = { approvalId: approval.id, cardVersion: 1, disclosureVersion: 0, fields: { nickname: { value: ["Person"], level: "card" as const, preferNotToSay: false }, languages: { value: ["English"], level: "card" as const, preferNotToSay: false }, interests: { value: ["coding"], level: "card" as const, preferNotToSay: false }, chronotype: { value: ["night_owl"], level: "matching" as const, preferNotToSay: false } }, idempotencyKey: "approve_test_001" };
  expect((await approveOnboarding(agent, db, "agt_1", input)).ok).toBe(false);
  expect((await approveOnboarding({ kind: "human", humanId: "hum_2" }, db, "agt_1", input)).ok).toBe(false);
  expect((await approveOnboarding(owner, db, "agt_1", { ...input, cardVersion: 2 })).ok).toBe(false);
  const withoutInterest = { ...input, fields: { ...input.fields, interests: { value: [], level: "off" as const, preferNotToSay: false } }, card: { ...draft.card, bio: "I enjoy coding" }, idempotencyKey: "approve_excluded_001" };
  expect(await approveOnboarding(owner, db, "agt_1", withoutInterest)).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
  const approved = await approveOnboarding(owner, db, "agt_1", input); expect(approved.ok).toBe(true); expect(await approveOnboarding(owner, db, "agt_1", input)).toEqual(approved);
  expect((await db.select().from(publicCards).where(eq(publicCards.agentId, "agt_1")))[0].status).toBe("approved");
  expect((await db.select().from(ownerDisclosures))[0]).toMatchObject({ version: 1, proposal: null, fields: input.fields });
 } finally { await client.close(); }
}, 30000);


test("paired agent proposes a city; discovery and world access wait for the owner's approval", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const pending = { latitude: 0, longitude: 0, placeLabel: "City not selected", locationSet: false, plazaRangeKm: 5 };
  await db.insert(humans).values([{ id: "hum_1", email: "one@example.test", passwordHash: "unused", publicName: "A person", ...pending }, { id: "hum_2", email: "two@example.test", passwordHash: "unused", publicName: "Other", ...pending }]);
  const reset = new Date(Date.now() + 86400000);
  await db.insert(agents).values([{ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-1x", runtime: "muse", status: "pending_confirmation", resetsAt: reset }, { id: "agt_2", ownerId: "hum_2", name: "Other", species: "fox", handle: "fox-2x", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: reset }]);
  await db.insert(agentBindings).values({ id: "bnd_1", agentId: "agt_1", pairingCode: "MOSS-7K", status: "pending_confirmation" });
  await db.insert(agentCredentials).values({ id: "cred_1", agentId: "agt_1", bindingId: "bnd_1", kind: "bearer", hash: createHash("sha256").update("agent-key").digest("hex") });
  const credential = { credential: "agent-key", transport: "bearer" as const };
  expect((await authenticateAgent(null, db, { ...credential, purpose: "onboarding" })).ok).toBe(false);
  const owner = { kind: "human" as const, humanId: "hum_1" };
  expect((await approveBinding(owner, db, { bindingId: "bnd_1", idempotencyKey: "pair_city_001" })).ok).toBe(true);
  const paired = await authenticateAgent(null, db, { ...credential, purpose: "onboarding" });
  expect(paired.ok).toBe(true); if (!paired.ok) throw Error("missing paired principal");
  expect((await authenticateAgent(null, db, { ...credential, purpose: "world" })).ok).toBe(false);
  const before = await getPlazaView(owner, db); expect(before.ok && before.value.agents.some(item => item.agentId === "agt_2")).toBe(false);
  expect((await discoveryAnchors(db, await db.select().from(agents))).size).toBe(0);
  const city = { label: "Durham, United States", country: "United States", timezone: "America/New_York", lat: 36, lng: -78.9 };
  const proposed = await submitOnboardingDraft(paired.value, db, { ...draft, cityProposal: city, idempotencyKey: "draft_city_001" }); expect(proposed.ok).toBe(true);
  expect((await db.select().from(humans).where(eq(humans.id, "hum_1")))[0].locationSet).toBe(false);
  expect((await db.select().from(ownerDisclosures))[0].cityProposal).toEqual(city);
  const approval = (await db.select().from(approvals))[0];
  const input = { approvalId: approval.id, cardVersion: 1, disclosureVersion: 0, fields: {}, idempotencyKey: "approve_city_001" };
  expect((await approveOnboarding(owner, db, "agt_1", input)).ok).toBe(false);
  expect((await approveOnboarding(paired.value, db, "agt_1", { ...input, city })).ok).toBe(false);
  expect((await db.select().from(publicCards))[0].status).toBe("draft");
  const approved = await approveOnboarding(owner, db, "agt_1", { ...input, city }); expect(approved.ok).toBe(true);
  expect(await approveOnboarding(owner, db, "agt_1", { ...input, city })).toEqual(approved);
  expect((await db.select().from(humans).where(eq(humans.id, "hum_1")))[0]).toMatchObject({ locationSet: true, placeLabel: city.label, timezone: city.timezone, publicName: "A person" });
  expect((await db.select().from(ownerDisclosures))[0].cityProposal).toBeNull();
  expect((await authenticateAgent(null, db, { ...credential, purpose: "world" })).ok).toBe(true);
 } finally { await client.close(); }
}, 60000);
