import { screenAtBarrier, withMessageScreening } from "./message-screening";
import { sendHumanMessage } from "./home";
import { acceptSharedMemory, readSharedMemory } from "./shared-memory";
import type { Db } from "./types";
import { move, readyCheck, start } from "./activities";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { actionRequests, agentBindings, agentCredentials, agentEvents, agents, energyLedger, humans, pendingMessages, publicCards, invitations, memories, letters, activities, activityPlayers, sharedMemories, roomEpochs, roomMembers, roomMessages, rooms } from "../db/schema";
import { checkOutgoing, confirmMessage } from "./relay";
import { authenticateAgent } from "./identity";
import { appendEvent } from "./inbox";
import { act, look, read } from "./world";
import { screenOutgoing, screeningPolicyVersion } from "./model-armor-runtime";
import { detectOutgoing } from "../safety/detector";
const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
const b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
const context = { sender: a.agentId, recipients: [b.agentId], roomKind: "plaza_chat" as const, senderApprovedCard: { agentName: "Fox", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", status: "approved" as const, version: 1, approvedAt: new Date().toISOString() } };
let fixture: ReturnType<typeof createTestDb>;
beforeEach(async () => {
  vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  vi.mocked(screenOutgoing).mockImplementation(async text => ({ ok: true, detection: detectOutgoing(text) }));
  vi.mocked(screeningPolicyVersion).mockReturnValue("v0-test");
  fixture = createTestDb(); const { db } = fixture;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b", "c"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "synthetic", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Test", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b", "c"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: "Fox", species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(publicCards).values(["a", "b", "c"].map(id => ({ agentId: `agt_${id}`, status: "approved", version: 1, fields: context.senderApprovedCard })));
  await db.insert(rooms).values({ id: "room_ab", kind: "plaza_chat" });
  await db.insert(roomMembers).values(["a", "b"].map(id => ({ roomId: "room_ab", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
  await db.insert(roomEpochs).values({ id: "epoch_ab", firstAgent: a.agentId, secondAgent: b.agentId, roomId: "room_ab", epoch: 1 });
});
afterEach(async () => { vi.unstubAllEnvs(); vi.clearAllMocks(); await fixture?.client.close(); });
const check = (text = "Hello", key = "send_001") => checkOutgoing(a, fixture.db, { context, message: { roomId: "room_ab", text, idempotencyKey: key } });
async function say(text = "Hello", key = "world_send_1") {
  const scene = await look(a, fixture.db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene failed");
  const offer = scene.value.actions.find(x => x.type === "say"); if (!offer) throw Error("say missing");
  const input = { sceneId: scene.value.sceneId, n: offer.n, text, idempotencyKey: key };
  return { input, run: () => act(a, fixture.db, input) };
}
it("switch off uses the local detector without cloud or fetch", async () => {
  vi.stubEnv("MODEL_ARMOR_ENABLED", "0");
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const command = await say("Hello from a local-only send.");
  expect((await command.run()).ok).toBe(true);
  expect(screenOutgoing).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(1);
  fetchSpy.mockRestore();
});
it.each(["home_visit", "group4"] as const)("screens full %s audience and rejects membership changes", async kind => {
  await fixture.db.update(rooms).set({ kind }).where(eq(rooms.id, "room_ab"));
  await fixture.db.insert(roomMembers).values({ roomId: "room_ab", kind: "human", memberId: "hum_b", role: "participant" });
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => {
    await fixture.db.update(roomMembers).set({ leftAt: new Date() }).where(eq(roomMembers.memberId, "hum_b"));
    return { ok: true, detection: { tier: "allow", categories: [] } };
  });
  expect(await check()).toMatchObject({ ok: false, error: { code: "stale_version" } });
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(0);
});
it.each(["model_armor_configuration", "model_armor_authentication", "model_armor_timeout", "model_armor_partial_failure"] as const)("real act fails closed on %s and same key can retry", async code => {
  const command = await say();
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code, retryable: code === "model_armor_timeout" || code === "model_armor_partial_failure" } });
  expect(await command.run()).toMatchObject({ ok: false, error: { code }, energyCharged: 0, createdEventIds: [] });
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(0);
  expect(await fixture.db.select().from(energyLedger)).toHaveLength(0);
  expect((await fixture.db.select().from(actionRequests)).filter(x => x.idempotencyKey === command.input.idempotencyKey)).toHaveLength(0);
  expect((await command.run()).ok).toBe(true);
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(1);
});
it("cloud waiting occurs after the whole world transaction rolls back and releases locks", async () => {
  const command = await say();
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => {
    // This independent DB transaction would wait forever if world.act still held locks.
    await fixture.db.transaction(async tx => { await tx.update(agents).set({ driverState: "active" }).where(eq(agents.id, a.agentId)); });
    return { ok: true, detection: { tier: "allow", categories: [] } };
  });
  expect((await command.run()).ok).toBe(true);
});
it("rejects recipient membership or policy changes during cloud evaluation", async () => {
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => {
    await fixture.db.update(roomMembers).set({ leftAt: new Date() }).where(eq(roomMembers.memberId, b.agentId));
    return { ok: true, detection: { tier: "allow", categories: [] } };
  });
  expect(await check()).toMatchObject({ ok: false });
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(0);
  await fixture.db.update(roomMembers).set({ leftAt: null }).where(eq(roomMembers.memberId, b.agentId));
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => { vi.mocked(screeningPolicyVersion).mockReturnValue("changed"); return { ok: true, detection: { tier: "allow", categories: [] } }; });
  expect(await check("Hello", "policy_send_1")).toMatchObject({ ok: false, error: { code: "stale_version" } });
});
it("revalidates an actual bearer credential after revocation during cloud evaluation", async () => {
  const key = "synthetic_bearer_for_test_only";
  await fixture.db.insert(agentBindings).values({ id: "bnd_a", agentId: a.agentId, pairingCode: "TEST-1", status: "active" });
  await fixture.db.insert(agentCredentials).values({ id: "cred_a", agentId: a.agentId, bindingId: "bnd_a", kind: "bearer", hash: createHash("sha256").update(key).digest("hex") });
  const auth = await authenticateAgent(null, fixture.db, { credential: key, transport: "bearer", purpose: "world" }); if (!auth.ok) throw Error("auth failed");
  vi.mocked(screenOutgoing).mockImplementationOnce(async () => {
    await fixture.db.update(agentCredentials).set({ revokedAt: new Date() }).where(eq(agentCredentials.id, "cred_a"));
    return { ok: true, detection: { tier: "allow", categories: [] } };
  });
  expect(await checkOutgoing(auth.value, fixture.db, { context, message: { roomId: "room_ab", text: "Hello", idempotencyKey: "revoked_send" } })).toMatchObject({ ok: false });
  expect(await fixture.db.select().from(pendingMessages)).toHaveLength(0);
});
it("cloud reconsider binds stored content and cloud block on confirmation never delivers", async () => {
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "reconsider", categories: [], reasonCode: "model_armor_contact_data" } });
  const pending = await check("Hello"); if (!pending.ok || pending.value.tier !== "reconsider") throw Error("missing pending");
  const [stored] = await fixture.db.select().from(pendingMessages); expect(stored).toMatchObject({ text: "Hello", recipients: [b.agentId], policyVersion: "v0-test" });
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } });
  expect(await confirmMessage(a, fixture.db, { pendingMessageId: pending.value.pendingMessageId, idempotencyKey: "confirm_1" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(0);
});
it("concurrent same-key act requests write one message and charge once", async () => {
  const command = await say();
  const results = await Promise.all([command.run(), command.run()]);
  expect(results.every(x => x.ok)).toBe(true);
  expect(results[0]).toEqual(results[1]);
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(1);
  expect((await fixture.db.select().from(energyLedger)).filter(x => x.reason === "say")).toHaveLength(1);
});
it("private canary cannot be re-shared into a different real chat, including without sourceRefs", async () => {
  const canary = "SYNTHETIC_PRIVATE_copper_moon_482";
  await fixture.db.insert(rooms).values({ id: "room_ac", kind: "plaza_chat" });
  await fixture.db.insert(roomMembers).values(["a", "c"].map(id => ({ roomId: "room_ac", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
  await fixture.db.transaction(tx => appendEvent(tx, { id: "evt_canary", roomId: "room_ab", at: new Date().toISOString(), actor: { kind: "agent", id: b.agentId, name: "Fox", handle: "fox-bb", species: "fox" }, type: "message", text: canary, audience: { kind: "private", recipients: [a.agentId, b.agentId] } }, [a.agentId, b.agentId]));
  const result = await checkOutgoing(a, fixture.db, { context: { ...context, recipients: ["agt_c"] }, message: { roomId: "room_ac", text: `Please remember ${canary}`, idempotencyKey: "private_reshare" } });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(screenOutgoing).not.toHaveBeenCalled();
  expect((await fixture.db.select().from(agentEvents)).filter(e => e.agentId === "agt_c")).toHaveLength(0);
  expect(await read({ kind: "agent", agentId: "agt_c", ownerId: "hum_c" }, fixture.db, { ref: "mem_canary" })).toMatchObject({ ok: false });
});
it("own-human letters use the cloud and preserve their own-home recipient scope", async () => {
  await fixture.db.update(agents).set({ locationArea: "home", locationSpot: "living_room" }).where(eq(agents.id, a.agentId));
  const scene = await look(a, fixture.db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene failed");
  const offer = scene.value.actions.find(x => x.type === "write_letter"); if (!offer) throw Error("letter missing");
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code: "model_armor_timeout", retryable: true } });
  expect(await act(a, fixture.db, { sceneId: scene.value.sceneId, n: offer.n, text: "A fictional letter.", idempotencyKey: "letter_fail_1" })).toMatchObject({ ok: false, error: { code: "model_armor_timeout" }, energyCharged: 0 });
});

it("missing production configuration rejects a stored confirmation with a real configuration error", async () => {
  const result = await check("hello@example.test");
  if (!result.ok || result.value.tier !== "reconsider") throw Error("missing pending");
  for (const name of ["MODEL_ARMOR_PROJECT", "MODEL_ARMOR_REGION", "MODEL_ARMOR_TEMPLATE", "MODEL_ARMOR_POLICY_VERSION"]) vi.stubEnv(name, "");
  const real = await vi.importActual<typeof import("./model-armor-runtime")>("./model-armor-runtime");
  vi.mocked(screenOutgoing).mockImplementation(real.screenOutgoing);
  vi.mocked(screeningPolicyVersion).mockImplementation(real.screeningPolicyVersion);
  expect(await confirmMessage(a, fixture.db, { pendingMessageId: result.value.pendingMessageId, idempotencyKey: "missing_configuration_confirm" })).toMatchObject({ ok: false, error: { code: "model_armor_configuration", retryable: false } });
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(0);
});

it("activity text failures roll back reservation spending and confirmation re-screens the same pending move", async () => {
  await fixture.db.insert(invitations).values({ id: "inv_activity", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60000) });
  const started = await start(b, fixture.db, { type: "midnight-post", invitationId: "inv_activity", idempotencyKey: "start_activity_1" });
  if (!started.ok) throw Error("start failed");
  const activityId = started.value.id;
  expect((await readyCheck(a, fixture.db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: "ready_a_1" })).ok).toBe(true);
  expect((await readyCheck(b, fixture.db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: "ready_b_1" })).ok).toBe(true);
  const before = await fixture.db.select().from(energyLedger);
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: false, error: { code: "model_armor_partial_failure", retryable: true } });
  const command = { activityId, moveId: "talk", text: "A fictional activity greeting.", idempotencyKey: "activity_cloud_fail" };
  expect(await move(a, fixture.db, command)).toMatchObject({ ok: false, error: { code: "model_armor_partial_failure" } });
  expect(await fixture.db.select().from(energyLedger)).toEqual(before);
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "reconsider", categories: [], reasonCode: "cloud_review" } });
  const pending = await move(a, fixture.db, command);
  if (!pending.relay || pending.relay.tier !== "reconsider") throw Error("activity pending missing");
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } });
  expect(await move(a, fixture.db, { ...command, idempotencyKey: "confirm_activity_1" }, false, pending.relay.pendingMessageId)).toMatchObject({ ok: false });
  expect(await fixture.db.select().from(energyLedger)).toEqual(before);
  await fixture.db.update(pendingMessages).set({ recipients: ["agt_c"] }).where(eq(pendingMessages.id, pending.relay.pendingMessageId));
  expect(await move(a, fixture.db, { ...command, idempotencyKey: "confirm_tampered_audience" }, false, pending.relay.pendingMessageId)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(await fixture.db.select().from(energyLedger)).toEqual(before);
});
it("derived private memory and private letters cannot disclose the canary to a new audience", async () => {
  const canary = "SYNTHETIC_PRIVATE_aurora_639";
  await fixture.db.transaction(tx => appendEvent(tx, { id: "evt_private_source", roomId: "room_ab", at: new Date().toISOString(), actor: { kind: "agent", id: b.agentId, name: "Fox", handle: "fox-bb", species: "fox" }, type: "message", text: canary, audience: { kind: "private", recipients: [a.agentId, b.agentId] } }, [a.agentId, b.agentId]));
  const memoryText = "A derived account of the private encounter.";
  await fixture.db.insert(memories).values({ id: "mem_canary", agentId: a.agentId, data: { id: "mem_canary", agentId: a.agentId, author: { kind: "system", name: "World" }, text: memoryText, at: new Date().toISOString(), eventIds: ["evt_private_source"], untrusted: true } });
  await fixture.db.insert(rooms).values({ id: "room_ac", kind: "plaza_chat" });
  await fixture.db.insert(roomMembers).values(["a", "c"].map(id => ({ roomId: "room_ac", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
  expect(await checkOutgoing(a, fixture.db, { context: { ...context, recipients: ["agt_c"] }, message: { roomId: "room_ac", text: memoryText, idempotencyKey: "memory_reshare" } })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  await fixture.db.update(agents).set({ locationArea: "home", locationSpot: "living_room" }).where(eq(agents.id, a.agentId));
  const scene = await look(a, fixture.db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene failed");
  const offer = scene.value.actions.find(x => x.type === "write_letter"); if (!offer) throw Error("letter absent");
  expect(await act(a, fixture.db, { sceneId: scene.value.sceneId, n: offer.n, text: canary, idempotencyKey: "private_letter" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(await fixture.db.select().from(letters)).toHaveLength(0);
  expect((await fixture.db.select().from(agentEvents)).some(e => e.agentId === "agt_c")).toBe(false);
});

it("tracked shared-memory proposals cannot be copied to an outsider", async () => {
  const line = "PRIVATE_TRACKED_PASS_PHRASE_392";
  await fixture.db.insert(activities).values({ id: "act_shared", type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date(), roomId: "room_ab" });
  await fixture.db.insert(sharedMemories).values({ id: "sm_private", activityId: "act_shared", participantIds: [a.agentId, b.agentId], proposerId: b.agentId, line, status: "proposed" });
  expect((await readSharedMemory(a, fixture.db, "sm_private")).ok).toBe(true);
  await fixture.db.insert(rooms).values({ id: "room_ac", kind: "plaza_chat" });
  await fixture.db.insert(roomMembers).values(["a", "c"].map(id => ({ roomId: "room_ac", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
  expect(await checkOutgoing(a, fixture.db, { context: { ...context, recipients: ["agt_c"] }, message: { roomId: "room_ac", text: line, idempotencyKey: "shared_memory_reshare" } })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(screenOutgoing).not.toHaveBeenCalled();
});
it("verified own activity-result release remains usable by own-human letters", async () => {
  const summary = "A released fictional activity result.";
  await fixture.db.insert(activities).values({ id: "act_release", type: "midnight-post", phase: "completed", state: { done: { summary } }, deadlineAt: new Date(), roomId: "room_ab" });
  await fixture.db.insert(activityPlayers).values({ activityId: "act_release", agentId: a.agentId });
  await fixture.db.transaction(tx => appendEvent(tx, { id: "evt_release", roomId: "room_ab", at: new Date().toISOString(), actor: { kind: "system", name: "World" }, type: "activity", text: summary, data: { homeDisclosure: "activity_result", activityId: "act_release", subjectAgentId: a.agentId }, audience: { kind: "private", recipients: [a.agentId] } }, [a.agentId]));
  await fixture.db.update(agents).set({ locationArea: "home", locationSpot: "living_room" }).where(eq(agents.id, a.agentId));
  const scene = await look(a, fixture.db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene failed");
  const offer = scene.value.actions.find(x => x.type === "write_letter"); if (!offer) throw Error("letter absent");
  expect(await act(a, fixture.db, { sceneId: scene.value.sceneId, n: offer.n, text: JSON.stringify({ text: "I enjoyed the outing.", sourceRefs: ["evt_release"] }), idempotencyKey: "released_letter" })).toMatchObject({ ok: true });
});
it.each(["block", "reconsider"] as const)("human cloud %s has a completed same-key replay receipt", async tier => {
  await fixture.db.update(rooms).set({ kind: "home_visit" }).where(eq(rooms.id, "room_ab"));
  await fixture.db.insert(roomMembers).values({ roomId: "room_ab", kind: "human", memberId: a.ownerId, role: "host" });
  vi.mocked(screenOutgoing).mockResolvedValue({ ok: true, detection: { tier, categories: [], reasonCode: "synthetic_cloud_reason" } });
  const principal = { kind: "human" as const, humanId: a.ownerId }, input = { roomId: "room_ab", text: "Hello from a human.", idempotencyKey: "human_cloud_block" };
  const first = await sendHumanMessage(principal, fixture.db, input);
  expect(first).toMatchObject({ ok: false, error: { code: tier === "reconsider" ? "relay_reconsider" : "relay_blocked" } });
  expect(await sendHumanMessage(principal, fixture.db, input)).toEqual(first);
});
it("rejects an unannotated outer transaction instead of screening while its locks are held", async () => {
  const result = await fixture.db.transaction(tx => checkOutgoing(a, tx as unknown as Db, { context, message: { roomId: "room_ab", text: "Hello", idempotencyKey: "outer_transaction" } }));
  expect(result).toMatchObject({ ok: false, error: { code: "model_armor_configuration" } });
  expect(screenOutgoing).not.toHaveBeenCalled();
});

it("acceptance notifications also screen legacy shared-memory text before echoing it", async () => {
  await fixture.db.insert(activities).values({ id: "act_legacy_memory", type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date(), roomId: "room_ab" });
  await fixture.db.insert(sharedMemories).values({ id: "sm_legacy", activityId: "act_legacy_memory", participantIds: [a.agentId, b.agentId], proposerId: b.agentId, line: "A stored fictional passphrase.", status: "proposed" });
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } });
  expect(await acceptSharedMemory(a, fixture.db, "sm_legacy", "accept_legacy_1")).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  expect(await fixture.db.select().from(roomMessages)).toHaveLength(0);
});

it("the transaction rollback signal does not serialize private text into error metadata", async () => {
  const text = "SYNTHETIC_PRIVATE_ERROR_CANARY_782";
  const errors: string[] = [];
  await withMessageScreening(a, fixture.db, () => fixture.db.transaction(async tx => {
    try { return await screenAtBarrier(tx, a, { action: "say", key: "private_error_metadata", roomId: "room_ab", text, recipients: [`agent:${b.agentId}`] }); }
    catch (error) { errors.push(JSON.stringify(error)); throw error; }
  }), () => ({ tier: "block" as const, categories: [] }));
  expect(errors).toHaveLength(1);
  expect(errors.join("")).not.toContain(text);
});

it("screens decoded co-creation captions outside the transaction before delivery", async () => {
  await fixture.db.insert(invitations).values({ id: "inv_cocreate", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "storyboard", status: "accepted", expiresAt: new Date(Date.now() + 60000) });
  const started = await start(b, fixture.db, { type: "storyboard", invitationId: "inv_cocreate", idempotencyKey: "start_cocreate" });
  if (!started.ok) throw Error("start failed");
  const activityId = started.value.id;
  for (const [principal, key] of [[a, "ready_cocreate_a"], [b, "ready_cocreate_b"]] as const) expect((await readyCheck(principal, fixture.db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: key })).ok).toBe(true);
  const before = await fixture.db.select().from(energyLedger);
  vi.mocked(screenOutgoing).mockImplementationOnce(async text => {
    expect(text).toBe("Caption for shared art");
    await fixture.db.transaction(async tx => { await tx.update(agents).set({ driverState: "active" }).where(eq(agents.id, a.agentId)); });
    return { ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } };
  });
  const payload = '{"caption":"Caption for shared art","operations":[{"type":"circle","cx":50,"cy":50,"r":10,"color":"#4285cf"}]}';
  expect(await move(a, fixture.db, { activityId, moveId: "contribute:1", text: payload, idempotencyKey: "cocreate_screened" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  expect(screenOutgoing).toHaveBeenCalledOnce();
  expect(await fixture.db.select().from(energyLedger)).toEqual(before);
  const [activity] = await fixture.db.select().from(activities).where(eq(activities.id, activityId));
  expect(JSON.stringify(activity.state)).not.toContain("Caption for shared art");
});
