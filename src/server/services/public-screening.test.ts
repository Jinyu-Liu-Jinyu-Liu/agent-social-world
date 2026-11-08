import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { actionRequests, agents, approvals, humanSessions, humans, publicCards } from "../db/schema";
import { authenticateHuman, signUpHuman } from "./identity";
import { decideApproval } from "./home";
import { saveCardDraft } from "./cards";
import { updateHomeSettings } from "./settings";
import { screenOutgoing, screeningPolicyVersion } from "./model-armor-runtime";

const owner = { kind: "human" as const, humanId: "hum_a" };
const card = { agentName: "Fox", ownerPublicName: "Owner", languages: ["English"], interests: ["music"], lookingFor: "friends", bio: "Hello", version: 1, status: "draft" as const, approvedAt: null };
const request = { approvalId: "apr_a", decision: { decision: "accept" as const, expectedVersion: 1 }, idempotencyKey: "publish_public_1" };
let fixture: ReturnType<typeof createTestDb>;
beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  vi.mocked(screeningPolicyVersion).mockReturnValue("policy-test");
  vi.mocked(screenOutgoing).mockResolvedValue({ ok: true, detection: { tier: "allow", categories: [] } });
  fixture = createTestDb(); const { db } = fixture;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "test", publicName: "Owner", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
  await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", handle: "fox-aa", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
  await db.insert(publicCards).values({ agentId: "agt_a", version: 1, status: "draft", fields: card });
  await db.insert(approvals).values({ id: "apr_a", humanId: "hum_a", kind: "approve_card", ref: "agt_a", status: "pending" });
});
afterEach(async () => { vi.unstubAllEnvs(); vi.restoreAllMocks(); await fixture.client.close(); });

it.each([
  ["model_armor_timeout", true], ["model_armor_unavailable", true],
  ["model_armor_configuration", false], ["model_armor_authentication", false], ["model_armor_invalid_response", false],
] as const)("does not publish on %s and returns retryable=%s", async (code, retryable) => {
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code, retryable } });
  expect(await decideApproval(owner, fixture.db, request)).toMatchObject({ ok: false, error: { code, retryable } });
  expect((await fixture.db.select().from(publicCards))[0].status).toBe("draft");
  expect((await fixture.db.select().from(approvals))[0].status).toBe("pending");
  expect(await fixture.db.select().from(actionRequests)).toHaveLength(0);
  expect((await decideApproval(owner, fixture.db, request)).ok).toBe(true);
});
it("cloud block never publishes or leaves a pending receipt", async () => {
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } });
  expect(await decideApproval(owner, fixture.db, request)).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  expect((await fixture.db.select().from(publicCards))[0].status).toBe("draft");
  expect(await fixture.db.select().from(actionRequests)).toHaveLength(0);
});
it("rejects changed card and revoked actual human session during screening", async () => {
  const token = "synthetic_session_token_for_test";
  await fixture.db.insert(humanSessions).values({ tokenHash: createHash("sha256").update(token).digest("hex"), humanId: owner.humanId, expiresAt: new Date(Date.now() + 60000) });
  const authenticated = await authenticateHuman(null, fixture.db, { sessionToken: token }); if (!authenticated.ok) throw Error("authentication failed");
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => {
    await fixture.db.update(publicCards).set({ version: 2, fields: { ...card, version: 2 } }).where(eq(publicCards.agentId, "agt_a"));
    return { ok: true, detection: { tier: "allow", categories: [] } };
  });
  expect((await decideApproval(authenticated.value, fixture.db, request)).ok).toBe(false);
  expect((await fixture.db.select().from(publicCards))[0].status).toBe("draft");
  await fixture.db.update(publicCards).set({ version: 1, fields: card }).where(eq(publicCards.agentId, "agt_a"));
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => {
    await fixture.db.delete(humanSessions).where(eq(humanSessions.humanId, owner.humanId));
    return { ok: true, detection: { tier: "allow", categories: [] } };
  });
  expect(await decideApproval(authenticated.value, fixture.db, { ...request, idempotencyKey: "revoked_session_1" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect((await fixture.db.select().from(publicCards))[0].status).toBe("draft");
});
it("screens card drafts and public-name changes and rolls back on error", async () => {
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code: "model_armor_timeout", retryable: true } });
  expect(await saveCardDraft(owner, fixture.db, { agentId: "agt_a", expectedVersion: 1, card: { ...card, version: 2 }, idempotencyKey: "save_card_001" })).toMatchObject({ ok: false, error: { code: "model_armor_timeout" } });
  expect((await fixture.db.select().from(publicCards))[0].version).toBe(1);
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code: "model_armor_timeout", retryable: true } });
  expect(await updateHomeSettings(owner, fixture.db, { publicName: "New name", idempotencyKey: "new_name_001" })).toMatchObject({ ok: false, error: { code: "model_armor_timeout" } });
  expect((await fixture.db.select().from(humans))[0].publicName).toBe("Owner");
});
it("rejects signup public names on a cloud error before creating an account", async () => {
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code: "model_armor_unavailable", retryable: true } });
  expect(await signUpHuman(null, fixture.db, { adultAttested: true, email: "new@example.test", password: "synthetic-password", publicName: "Another", location: { lat: 0, lng: 0, label: "Here, Testland", country: "Testland", timezone: "UTC" }, plazaRangeKm: 5, idempotencyKey: "signup_fail_1" })).toMatchObject({ ok: false, error: { code: "model_armor_unavailable", retryable: true } });
  expect(await fixture.db.select().from(humans)).toHaveLength(1);
});
it("off leaves publish, public-name changes and signup local with no fetch", async () => {
  vi.stubEnv("MODEL_ARMOR_ENABLED", "0");
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  expect((await decideApproval(owner, fixture.db, request)).ok).toBe(true);
  expect((await saveCardDraft(owner, fixture.db, { agentId: "agt_a", expectedVersion: 1, card: { ...card, version: 2 }, idempotencyKey: "save_card_off" })).ok).toBe(true);
  expect((await updateHomeSettings(owner, fixture.db, { publicName: "New name", idempotencyKey: "new_name_off" })).ok).toBe(true);
  expect((await signUpHuman(null, fixture.db, { adultAttested: true, email: "new@example.test", password: "synthetic-password", publicName: "Another", location: { lat: 0, lng: 0, label: "Here, Testland", country: "Testland", timezone: "UTC" }, plazaRangeKm: 5, idempotencyKey: "signup_off_1" })).ok).toBe(true);
  expect(screenOutgoing).not.toHaveBeenCalled(); expect(fetchSpy).not.toHaveBeenCalled();
});
