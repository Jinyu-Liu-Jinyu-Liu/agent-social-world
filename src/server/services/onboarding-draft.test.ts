import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { agents, approvals, humans, ownerDisclosures, publicCards } from "../db/schema";
import { submitOnboardingDraft, OnboardingDraftSchema } from "./onboarding-draft";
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
