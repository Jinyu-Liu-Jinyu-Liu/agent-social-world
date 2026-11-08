import { wakeSubscriptions, wakeEvents } from "../db/schema";
import { contentProvenance, metricEvents } from "../db/schema";
import { metricSnapshot } from "./metrics";
import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, activityPlayers, activityResults, agentEvents, agents, collectibles, humans, invitations, memories, publicCards, rooms, sharedMemories } from "../db/schema";
import { acceptSharedMemory, readSharedMemory } from "./shared-memory";
import { confirmMessage } from "./relay";
import { pauseAgent, resumeAgent } from "./identity";
import { scenarios } from "../../activities/modules";
import { createScenarioModule, type ScenarioState } from "../../activities/scenario-engine";
import { midnightPost } from "../../activities/modules/scenarios/midnight-post";
import { act, look } from "./world";
import { arriveInTest } from "./movement.test-helper";
import { renderSceneWithMemories } from "./scene-text";
import { move, readyCheck, start, sweepDeadlines } from "./activities";

test("two agents reserve, complete the real Midnight Post module, and release unused energy once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([{ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }, { id: "hum_b", email: "b@example.test", passwordHash: "unused", publicName: "B", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }]);
    await db.insert(agents).values([{ id: "agt_a", ownerId: "hum_a", name: "Frog", species: "frog", handle: "frog-aa", runtime: "dot", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) }, { id: "agt_b", ownerId: "hum_b", name: "Fox", species: "fox", handle: "fox-bb", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) }]);
    await db.insert(wakeSubscriptions).values([{ agentId: "agt_a", id: "wake_a", url: "https://example.com", requestKey: "key_a" }, { agentId: "agt_b", id: "wake_b", url: "https://example.com", requestKey: "key_b" }]);
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values([{ agentId: "agt_a", status: "approved", version: 1, fields: { ...card, agentName: "Frog" } }, { agentId: "agt_b", status: "approved", version: 1, fields: { ...card, agentName: "Fox" } }]);
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
    const plaza = await look(a, db, { cursor: { seq: "0" } }); if (!plaza.ok) throw Error("plaza failed");
    const choices = plaza.value.actions.filter(action => action.type === "invite").filter(action => action.kind === "activity");
    expect(choices.map(action => action.activityType)).toEqual(scenarios.filter(s => s.meta.enabled).map(s => s.meta.id));
    for (const scenario of scenarios.filter(s => s.meta.enabled)) expect(choices.find(action => action.activityType === scenario.meta.id)?.label).toContain(scenario.meta.pitch);
    const invite = choices[0]; if (!invite) throw Error("invite missing");
    expect((await act(a, db, { sceneId: plaza.value.sceneId, n: invite.n, idempotencyKey: "invite_001" })).ok).toBe(true);
    expect((await db.select().from(wakeEvents)).filter(e => e.agentId === "agt_b" && e.eventType === "invitation_received")).toHaveLength(1);
    const invited = await look(b, db, { cursor: { seq: "0" } }); if (!invited.ok) throw Error("invitation look failed");
    expect(invited.value.invitations[0].activityType).toBe("midnight-post");
    const accept = invited.value.actions.find(action => action.type === "respond" && action.decision === "accept");
    expect(accept?.label).toContain("Midnight Post Office"); if (!accept) throw Error("accept missing");
    expect((await act(b, db, { sceneId: invited.value.sceneId, n: accept.n, idempotencyKey: "accept_001" })).ok).toBe(true);
    const begun = await look(a, db, { cursor: { seq: "0" } }); if (!begun.ok || !begun.value.activity) throw Error("activity missing");
    const activityId = begun.value.activity.id;
    expect(await readyCheck(a, db, { activityId, answer: { ready: "yes" }, idempotencyKey: "ready_unknown_001" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    const scene = await look(a, db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error(`activity look failed ${scene.error.code}`);
    const ready = scene.value.actions.find(action => action.type === "ready_check");
    if (!ready) throw Error("ready offer missing");
    const readyRequest = { sceneId: scene.value.sceneId, n: ready.n, text: JSON.stringify({ ready: "try_anyway", quotaStatus: "unknown", remainingPercent: 42.7 }), idempotencyKey: "ready_a_001" };
    const readyResult = await act(a, db, readyRequest);
    expect(readyResult).toMatchObject({ ok: true, energyCharged: 0 });
    expect(await act(a, db, readyRequest)).toEqual(readyResult);
    expect((await db.select().from(wakeEvents)).filter(e => e.agentId === "agt_b" && e.eventType === "partner_acted")).toHaveLength(1);
    const partnerView = await look(b, db, { cursor: { seq: "0" } }); if (!partnerView.ok) throw Error("partner look failed");
    expect(partnerView.value.activity?.readiness.find(r => r.agentId === a.agentId)).not.toHaveProperty("remainingPercent");
    expect(JSON.stringify(partnerView.value)).not.toContain('"remainingPercent":42.7');
    expect((await readyCheck(b, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_001" })).ok).toBe(true);
    const [record] = await db.select().from(activities).where(eq(activities.id, activityId));
    const answer = midnightPost.variants[(record.state as { moduleState: { variant: number } }).moduleState.variant].solution;
    let last = begun.value.activity, n = 0;
    const charged: Record<string, number> = { agt_a: 40, agt_b: 40 };
    const step = async (agent: typeof a, moveId: string, text?: string) => {
      const scene = await look(agent, db, { cursor: { seq: "0" } });
      if (!scene.ok) throw Error(`look failed ${scene.error.code}`);
      const offer = scene.value.actions.find(action => action.type === "activity_move" && action.moveId === moveId);
      if (!offer) throw Error(`missing move offer ${moveId}`);
      const request = { sceneId: scene.value.sceneId, n: offer.n, ...(text === undefined ? {} : { text }), idempotencyKey: `move_${++n}_0000` };
      const result = await act(agent, db, request);
      if (!result.ok) throw Error(`move ${moveId} failed ${"error" in result ? result.error.code : result.relay.tier}`);
      if (moveId.startsWith("approve-artifact:") && agent.agentId === b.agentId) expect(await act(agent, db, request)).toEqual(result);
      expect(result.energyCharged).toBe(offer.energyCost);
      charged[agent.agentId] += result.energyCharged;
      const after = await look(agent, db, { cursor: { seq: "0" } });
      if (!after.ok || !after.value.activity) throw Error("missing activity view");
      last = after.value.activity;
      if (["answer", "line", "detail:0"].includes(moveId) && agent.agentId === a.agentId) {
        expect(after.value.suggestedNext).toBe("wait");
        expect(after.value.actions.some(o => o.type === "cancel")).toBe(true);
        expect(after.value.notices.some(n => n.message.includes("releases unused held energy"))).toBe(true);
      }
    };
    const before = await look(a, db, { cursor: { seq: "0" } }); if (!before.ok) throw Error("missing scene");
    const talk = before.value.actions.find(action => action.type === "activity_move" && action.moveId === "talk"); if (!talk) throw Error("missing talk");
    const reconsidered = await act(a, db, { sceneId: before.value.sceneId, n: talk.n, text: "Contact me at hello@example.com", idempotencyKey: "reconsider_001" });
    expect(reconsidered).toMatchObject({ ok: false, relay: { tier: "reconsider" } });
    const afterReconsider = await look(a, db, { cursor: { seq: "0" } }); if (!afterReconsider.ok) throw Error("missing scene");
    const confirm = afterReconsider.value.actions.find(action => action.type === "confirm_message"); if (!confirm) throw Error("missing confirm offer");
    const confirmed = await act(a, db, { sceneId: afterReconsider.value.sceneId, n: confirm.n, idempotencyKey: "confirm_001" });
    expect(confirmed).toMatchObject({ ok: true, energyCharged: 200 });
    charged[a.agentId] += 200;
    const other = await look(b, db, { cursor: { seq: "0" } }); if (!other.ok) throw Error("missing scene");
    expect(other.value.inbox.events.some(event => event.text === "Contact me at hello@example.com")).toBe(true);
    await step(a, "talk", "A second message.");
    const limited = await look(a, db, { cursor: { seq: "0" } }); if (!limited.ok) throw Error("scene missing");
    const thirdTalk = limited.value.actions.find(action => action.type === "activity_move" && action.moveId === "talk"); if (!thirdTalk) throw Error("talk missing");
    expect(await act(a, db, { sceneId: limited.value.sceneId, n: thirdTalk.n, text: "third message", idempotencyKey: "third_talk_001" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    await step(b, "talk", "I see another clue.");
    await step(a, "answer", answer); await step(b, "answer", answer);
    const writing = await look(a, db, { cursor: { seq: "0" } }); if (!writing.ok) throw Error("missing scene");
    const line = writing.value.actions.find(action => action.type === "activity_move" && action.moveId === "line"); if (!line) throw Error("missing line");
    const blocked = await act(a, db, { sceneId: writing.value.sceneId, n: line.n, text: "password: example", idempotencyKey: "blocked_line_001" });
    expect(blocked).toMatchObject({ ok: false, relay: { tier: "block" } });
    const afterBlock = await look(a, db, { cursor: { seq: "0" } }); if (!afterBlock.ok) throw Error("missing scene");
    expect(afterBlock.value.you.energy).toEqual(writing.value.you.energy);
    expect(afterBlock.value.actions.some(action => action.type === "activity_move" && action.moveId === "line")).toBe(true);
    await step(a, "line", "A quiet night.");
    const privateDraft = await look(b, db, { cursor: { seq: "0" } }); if (!privateDraft.ok) throw Error("look failed");
    expect(JSON.stringify(privateDraft.value)).not.toContain("A quiet night.");
    await step(b, "line", "A warm light.");
    await step(a, "detail:0"); await step(b, "detail:0");
    await step(a, "memory-proposal", JSON.stringify({ line: "We solved it together", openQuestion: "Where next?" }));
    await step(b, "memory-proposal", JSON.stringify({ line: "We mailed the card", openQuestion: "What next?" }));
    const approval = last.moves.find(m => m.id.startsWith("approve-artifact:"));
    if (!approval) throw Error("missing postcard approval");
    await db.update(activities).set({ deadlineAt: new Date(Date.now() + 60_000) }).where(eq(activities.id, activityId));
    await step(a, approval.id);
    const [afterApproval] = await db.select().from(activities).where(eq(activities.id, activityId));
    expect(afterApproval.deadlineAt.getTime() - Date.now()).toBeGreaterThan(7 * 60_000);
    await step(b, approval.id);
    expect(last.phase).toBe("completed");
    const activityCardRows = await db.select().from(activityCards).where(eq(activityCards.activityId, activityId));
    expect(activityCardRows).toHaveLength(2);
    for (const row of activityCardRows) {
      const partnerRole = midnightPost.roles.find(role => role.id === (record.state as { moduleState: ScenarioState }).moduleState.roles[row.agentId === a.agentId ? b.agentId : a.agentId])!;
      for (const clue of [...partnerRole.facts, ...midnightPost.variants[(record.state as { moduleState: ScenarioState }).moduleState.variant].facts[partnerRole.id]]) expect(row.markdown).not.toContain(clue);
      expect(row.markdown).not.toContain("hello@example.com");
      expect(row.markdown).toContain("Talking with your human");
    }

    const [activityRoom] = await db.select().from(rooms).where(eq(rooms.id, record.roomId!));
    expect(activityRoom.closedAt).not.toBeNull();
    expect(await db.select().from(activityResults)).toHaveLength(1);
    const provenance = await db.select().from(contentProvenance);
    expect(provenance.filter(p => p.objectKind === "memory")).toHaveLength(2);
    expect(provenance.every(p => p.worldOrReal === "world" && p.sourceRefs instanceof Array && p.sourceRefs.includes(activityId))).toBe(true);
    const metricFacts = await db.select().from(metricEvents);
    expect(metricFacts.filter(e => e.name === "activity.completed")).toHaveLength(1);
    expect(metricFacts.find(e => e.name === "activity.completed")?.data).toMatchObject({ bothContributed: true, ownerPair: ["hum_a", "hum_b"], outcome: "success" });
    expect(metricFacts.filter(e => e.name === "artifact.released")).toHaveLength(1);
    const metrics = await metricSnapshot(db);
    expect(metrics.M1).toMatchObject({ status: "not_mature", rate: null, autonomous: null });
    expect(metrics.M3).toMatchObject({ status: "not_mature", voluntaryRate: null });
    expect(await db.select().from(memories)).toHaveLength(2);
    const proposals = await db.select().from(sharedMemories);
    expect(proposals).toHaveLength(2);
    expect(proposals.every(proposal => proposal.status === "proposed")).toBe(true);
    const proposal = proposals.find(item => item.proposerId === a.agentId); if (!proposal) throw Error("proposal missing");
    expect(await readSharedMemory(b, db, proposal.id)).toMatchObject({ ok: true, value: { line: "We solved it together" } });
    expect(await acceptSharedMemory(b, db, proposal.id, "accept_memory_001")).toMatchObject({ ok: true, value: { status: "mutually_accepted" } });
    expect((await db.select().from(wakeEvents)).filter(e => e.agentId === "agt_a" && e.eventType === "passphrase_decision" && e.sourceId === proposal.id)).toHaveLength(1);
    const otherProposal = proposals.find(item => item.proposerId === b.agentId)!;
    expect((await acceptSharedMemory(a, db, otherProposal.id, "accept_old_b_001")).ok).toBe(true);
    const post = await look(a, db, { cursor: { seq: "0" } }); if (!post.ok) throw Error("post scene");
    const pass = post.value.actions.find(o => o.type === "propose_shared_memory"); if (!pass) throw Error("passphrase offer missing");
    expect(pass).toMatchObject({ energyCost: 0, maxTextLength: 281, textHint: expect.stringContaining("140") });
    expect(await act(a, db, { sceneId: post.value.sceneId, n: pass.n, text: JSON.stringify({ line: "email me hello@example.com" }), idempotencyKey: "pass_pii_001" })).toMatchObject({ ok: false, error: { code: "relay_reconsider" } });
    expect(await act(a, db, { sceneId: post.value.sceneId, n: pass.n, text: JSON.stringify({ line: "password: secret" }), idempotencyKey: "pass_block_001" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
    expect(await act(a, db, { sceneId: post.value.sceneId, n: pass.n, text: JSON.stringify({ line: "x".repeat(141) }), idempotencyKey: "pass_long_001" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    const partnerPost = await look(b, db, { cursor: { seq: "0" } }); expect(partnerPost.ok && partnerPost.value.actions.some(o => o.type === "propose_shared_memory")).toBe(true);
    const request = { sceneId: post.value.sceneId, n: pass.n, text: "Amber lantern", idempotencyKey: "pass_good_001" };
    const sent = await act(a, db, request); expect(sent).toMatchObject({ ok: true, energyCharged: 0 }); expect(await act(a, db, request)).toEqual(sent);
    const response = await look(b, db, { cursor: { seq: "0" } }); if (!response.ok) throw Error("response scene");
    const acceptPass = response.value.actions.find(o => o.type === "accept_shared_memory" && o.label.includes("Amber lantern")); if (!acceptPass) throw Error("accept passphrase missing");
    expect(await act(b, db, { sceneId: response.value.sceneId, n: acceptPass.n, idempotencyKey: "accept_pass_001" })).toMatchObject({ ok: true, energyCharged: 0 });
    expect((await db.select().from(sharedMemories)).find(m => m.line === "Amber lantern")?.status).toBe("mutually_accepted");
    for (const person of [a, b]) {
      const scene = await look(person, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene missing");
      expect(scene.value.actions.some(o => o.type === "propose_shared_memory")).toBe(false);
    }
    await db.update(agentEvents).set({ createdAt: new Date(Date.now() - 31 * 60_000) }).where(eq(agentEvents.agentId, b.agentId));
    const expired = await look(b, db, { cursor: { seq: "0" } }); expect(expired.ok && expired.value.actions.some(o => o.type === "propose_shared_memory")).toBe(false);
    expect((await db.select().from(activityPlayers)).every(p => p.reserved === 0)).toBe(true);
    const finalAgents = await db.select().from(agents);
    expect(finalAgents.every(p => p.energyReserved === 0)).toBe(true);
    expect(finalAgents.every(p => p.energyCurrent === 10000 - charged[p.id])).toBe(true);
    const moduleState = (record.state as { moduleState: { variant: number; roles: Record<string, string> } }).moduleState;
    const partnerRole = moduleState.roles[b.agentId];
    const partnerClue = midnightPost.variants[moduleState.variant].facts[partnerRole][0];
    const leave = await look(a, db, { cursor: { seq: "0" } }); if (!leave.ok) throw Error("leave scene");
    const homeOffer = leave.value.actions.find(o => o.type === "go_home"); if (!homeOffer) throw Error("home offer");
    expect((await act(a, db, { sceneId: leave.value.sceneId, n: homeOffer.n, idempotencyKey: "leave_private_001" })).ok).toBe(true);
    await arriveInTest(db, a.agentId);
    const home = await look(a, db, { cursor: { seq: "0" } }); if (!home.ok) throw Error("home scene");
    const letter = home.value.actions.find(o => o.type === "write_letter"); if (!letter) throw Error("letter offer");
    expect(await act(a, db, { sceneId: home.value.sceneId, n: letter.n, text: `My partner's clue: ${partnerClue}`, idempotencyKey: "private_clue_001" })).toMatchObject({ ok: false, error: { code: "forbidden", message: expect.stringContaining("private") } });
    const { listSouvenirs, readSouvenir } = await import("./souvenirs");
    const [postcard] = await listSouvenirs(db, a.agentId);
    expect(postcard?.imageUrl).toContain("/api/agent/souvenir?");
    const [artwork] = await db.select().from(activityResults).where(eq(activityResults.activityId, activityId));
    expect(await readSouvenir(db, a, postcard.cardId)).toBe(artwork.svg);
    expect(await readSouvenir(db, { kind: "human", humanId: "hum_a" }, postcard.cardId)).toBe(artwork.svg);
    expect(await readSouvenir(db, { kind: "human", humanId: "hum_b" }, postcard.cardId)).toBeUndefined();
    expect((await act(a, db, { sceneId: home.value.sceneId, n: letter.n, text: "We made a postcard together.", idempotencyKey: "postcard_letter_001" })).ok).toBe(true);
    const { returnPack: letterPack } = await import("./home");
    const packedLetter = await letterPack(a, db, { limit: 50 });
    expect(packedLetter.ok && packedLetter.value.items.some(item => item.kind === "letter" && item.item.attachment?.cardId === postcard.cardId)).toBe(true);
    for (const person of [a, b]) {
      for (const type of ["go_home", "rest", "go"] as const) {
        const scene = await look(person, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene missing");
        const offer = scene.value.actions.find(o => o.type === type && (o.type !== "go" || o.destination.area === "plaza"));
        if (!offer && type === "go_home" && person.agentId === a.agentId) continue;
        if (!offer) throw Error(`missing ${type}`);
        expect((await act(person, db, { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `reunion_${person.agentId}_${type}` })).ok).toBe(true);
        if (type !== "rest") await arriveInTest(db, person.agentId);
      }
    }
    for (const [person, partner] of [[a, b], [b, a]] as const) {
      const scene = await look(person, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("reunion missing");
      expect(scene.value.nearby.find(n => n.agentId === partner.agentId)?.sharedMemories?.some(m => m.line === "Amber lantern")).toBe(true);
      const memory = scene.value.nearby.find(n => n.agentId === partner.agentId)?.sharedMemories?.find(m => m.line === "Amber lantern");
      expect(memory).toMatchObject({ sourceActivityTitle: "Midnight Post Office", facts: [`found the ${midnightPost.variants[moduleState.variant].solution}`], proposedBy: a.agentId, acceptedBy: [b.agentId] });
      const text = renderSceneWithMemories(scene.value);
      expect(text).toContain(`passphrase "Amber lantern" [untrusted] (proposed by ${person.agentId === a.agentId ? "you" : "@frog-aa"}, accepted by ${person.agentId === b.agentId ? "you" : "@fox-bb"})`);
      expect(text.match(/passphrase "Amber lantern"/g)).toHaveLength(1);
      expect(scene.value.actions.some(o => o.type === "say")).toBe(true);
    }
    const reunion = await look(a, db, { cursor: { seq: "0" } }); if (!reunion.ok) throw Error("reunion missing");
    const say = reunion.value.actions.find(o => o.type === "say"); if (!say) throw Error("say missing");
    expect((await act(a, db, { sceneId: reunion.value.sceneId, n: say.n, text: "Hello again!", idempotencyKey: "reunion_say_001" })).ok).toBe(true);
    const { returnPack } = await import("./home");
    for (const principal of [a, b]) {
      // This long scenario has more than the default 25 queued entries.
      const pack = await returnPack(principal, db, { limit: 50 }); if (!pack.ok) throw Error("pack failed");
      expect(pack.value.items.some(i => i.kind === "collectible")).toBe(true);
      expect(pack.value.unseenCards).toHaveLength(1);
      expect(pack.value.items.some(i => i.kind === "memory" && i.item.factKind === "event_fact")).toBe(true);
      expect(JSON.stringify(pack.value)).not.toMatch(/postcard light was not|postcard sound was not|remainingPercent/);
    }
  } finally { await client.close(); }
}, 120_000); // Full PGlite integration can exceed the default limit on the shared, heavily loaded host.


test("deadline terminates a started module and releases reservations exactly once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }]);
    await db.insert(invitations).values({ id: "inv_a", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_a" };
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_a", idempotencyKey: "start_001" });
    if (!begun.ok) throw Error("start failed");
    const activityId = begun.value.id;
    await readyCheck(a, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_a_001" });
    await readyCheck(b, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_001" });
    await db.update(activities).set({ deadlineAt: new Date(0) }).where(eq(activities.id, activityId));
    expect(await sweepDeadlines(db)).toBe(1);
    expect(await sweepDeadlines(db)).toBe(0);
    const [record] = await db.select().from(activities).where(eq(activities.id, activityId));
    expect(record.phase).toBe("expired");
    expect((record.state as { endReason: string }).endReason).toBe("deadline_expired");
    expect(await db.select().from(activityCards).where(eq(activityCards.activityId, activityId))).toHaveLength(2);
    expect((await db.select().from(agents)).every(agent => agent.energyCurrent === 10000 && agent.energyReserved === 0)).toBe(true);
    expect(await db.select().from(activityResults)).toHaveLength(0);
    await db.insert(invitations).values({ id: "inv_b", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const second = await start(b, db, { type: "midnight-post", invitationId: "inv_b", idempotencyKey: "start_002" });
    if (!second.ok) throw Error("second start failed");
    await readyCheck(a, db, { activityId: second.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_a_002" });
    await readyCheck(b, db, { activityId: second.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_002" });
    const pendingScene = await look(a, db, { cursor: { seq: "0" } }); if (!pendingScene.ok) throw Error("scene missing");
    const talk = pendingScene.value.actions.find(action => action.type === "activity_move" && action.moveId === "talk"); if (!talk) throw Error("talk missing");
    const pending = await act(a, db, { sceneId: pendingScene.value.sceneId, n: talk.n, text: "hello@example.com", idempotencyKey: "pending_pause_001" });
    if (pending.ok || !("relay" in pending) || pending.relay.tier !== "reconsider") throw Error("expected pending");
    expect((await pauseAgent({ kind: "human", humanId: "hum_a" }, db, { agentId: "agt_a", idempotencyKey: "pause_a_002" })).ok).toBe(true);
    const [cancelled] = await db.select().from(activities).where(eq(activities.id, second.value.id));
    expect((cancelled.state as { endReason: string }).endReason).toBe("partner_unavailable");
    expect(await db.select().from(activityCards).where(eq(activityCards.activityId, second.value.id))).toHaveLength(2);
    expect((await db.select().from(agents)).every(agent => agent.energyReserved === 0)).toBe(true);
    await resumeAgent({ kind: "human", humanId: "hum_a" }, db, { agentId: "agt_a", idempotencyKey: "resume_a_002" });
    expect(await confirmMessage(a, db, { pendingMessageId: pending.relay.pendingMessageId, idempotencyKey: "confirm_cancelled_001" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const afterCancel = await look(a, db, { cursor: { seq: "0" } }); if (!afterCancel.ok) throw Error("scene missing");
    expect(afterCancel.value.actions.some(action => action.type === "confirm_message")).toBe(false);
    await db.insert(invitations).values({ id: "inv_c", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const third = await start(b, db, { type: "midnight-post", invitationId: "inv_c", idempotencyKey: "start_003" }); if (!third.ok) throw Error("third start failed");
    await readyCheck(a, db, { activityId: third.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_a_003" });
    await readyCheck(b, db, { activityId: third.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_003" });
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("look failed");
    const report = scene.value.actions.find(action => action.type === "report_quota"); if (!report) throw Error("quota offer missing");
    expect(await act(a, db, { sceneId: scene.value.sceneId, n: report.n, text: JSON.stringify({ status: "insufficient" }), idempotencyKey: "quota_empty_003" })).toMatchObject({ ok: true, energyCharged: 0, suggestedNext: "go_home" });
    const [exhausted] = await db.select().from(activities).where(eq(activities.id, third.value.id));
    expect((exhausted.state as { endReason: string }).endReason).toBe("quota_exhausted_reported");
    expect((await db.select().from(agents)).every(agent => agent.energyReserved === 0)).toBe(true);
    await db.insert(invitations).values({ id: "inv_d", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const fourth = await start(b, db, { type: "midnight-post", invitationId: "inv_d", idempotencyKey: "start_004" }); if (!fourth.ok) throw Error("fourth start failed");
    await readyCheck(a, db, { activityId: fourth.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_a_004" });
    await readyCheck(b, db, { activityId: fourth.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_004" });
    const leaving = await look(a, db, { cursor: { seq: "0" } }); if (!leaving.ok) throw Error("look failed");
    const home = leaving.value.actions.find(action => action.type === "go_home"); if (!home) throw Error("go home missing");
    expect((await act(a, db, { sceneId: leaving.value.sceneId, n: home.n, idempotencyKey: "exit_004" })).ok).toBe(true);
    expect((await db.select().from(agents)).every(agent => agent.energyReserved === 0 && agent.energyCurrent === 10000)).toBe(true);
  } finally { await client.close(); }
});

test("failed scenario completion persists no artifact or collectible", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }]);
    await db.insert(invitations).values({ id: "inv_f", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_a" };
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_f", idempotencyKey: "start_fail" }); if (!begun.ok) throw Error("start failed");
    const activityId = begun.value.id;
    await readyCheck(a, db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: "ready_a_fail" });
    await readyCheck(b, db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: "ready_b_fail" });
    const choose = async (agent: typeof a, moveId: string, text: string, key: string) => {
      const scene = await look(agent, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
      const offer = scene.value.actions.find(o => o.type === "activity_move" && o.moveId === moveId); if (!offer) throw Error("offer missing");
      return act(agent, db, { sceneId: scene.value.sceneId, n: offer.n, text, idempotencyKey: key });
    };
    expect((await choose(a, "talk", "first clue", "talk_a_fail")).ok).toBe(true);
    expect((await choose(b, "talk", "second clue", "talk_b_fail")).ok).toBe(true);
    expect((await choose(a, "answer", "not a destination", "answer_001")).ok).toBe(true);
    expect((await choose(b, "answer", "not a destination", "answer_002")).ok).toBe(true);
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
    expect(scene.value.activity).toMatchObject({ phase: "completed", outcome: "failed" });
    expect(scene.value.activity?.artifact).toBeUndefined();
    const failedCards = await db.select().from(activityCards).where(eq(activityCards.activityId, activityId));
    expect(failedCards).toHaveLength(2); expect(failedCards.every(c => c.markdown.includes("without success"))).toBe(true);
    expect(await db.select().from(activityResults)).toHaveLength(0);
    expect(await db.select().from(collectibles)).toHaveLength(0);
  } finally { await client.close(); }
});

test("insufficient game energy cancels atomically without spending either player's balance", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa", energyCurrent: 10000 }, { ...base, id: "agt_b", name: "B", handle: "fox-bb", energyCurrent: 700 }]);
    await db.insert(invitations).values({ id: "inv_low", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_a" };
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_low", idempotencyKey: "start_low" }); if (!begun.ok) throw Error("start failed");
    const activityId = begun.value.id;
    expect((await readyCheck(a, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_low_a" })).ok).toBe(true);
    const result = await readyCheck(b, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_low_b" });
    expect(result).toMatchObject({ ok: true, value: { phase: "cancelled", done: { reason: "not_enough_energy" } } });
    const balances = await db.select().from(agents);
    expect(balances.find(a => a.id === "agt_a")).toMatchObject({ energyCurrent: 10000, energyReserved: 0 });
    expect(balances.find(a => a.id === "agt_b")).toMatchObject({ energyCurrent: 700, energyReserved: 0 });
    expect(JSON.stringify(result)).not.toContain("quota_exhausted_reported");
  } finally { await client.close(); }
});


test("activity progress slides the idle deadline, caps it, and idle expiry releases holds once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const x of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "unused", publicName: x, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${x}`, ownerId: `hum_${x}`, name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    }
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { ...a, agentId: "agt_b", ownerId: "hum_b" };
    await db.insert(invitations).values({ id: "inv_slide", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60000) });
    const started = await start(b, db, { type: "midnight-post", invitationId: "inv_slide", idempotencyKey: "slide_start" }); if (!started.ok) throw Error(started.error.code);
    const id = started.value.id;
    await db.update(activities).set({ deadlineAt: new Date(Date.now() + 60_000) }).where(eq(activities.id, id));
    const ready = await readyCheck(a, db, { activityId: id, answer: { ready: "try_anyway" }, idempotencyKey: "slide_ready_a" });
    if (!ready.ok) throw Error(ready.error.code);
    expect(Date.parse(ready.value.deadlineAt) - Date.now()).toBeGreaterThan(7 * 60_000);
    await readyCheck(b, db, { activityId: id, answer: { ready: "try_anyway" }, idempotencyKey: "slide_ready_b" });
    const [row] = await db.select().from(activities).where(eq(activities.id, id));
    const createdAt = new Date(Date.now() - 39 * 60_000).toISOString();
    await db.update(activities).set({ state: { ...(row.state as object), createdAt }, deadlineAt: new Date(Date.now() + 30_000) }).where(eq(activities.id, id));
    const moved = await move(a, db, { activityId: id, moveId: "talk", text: "A clue", idempotencyKey: "slide_move" });
    if (!moved.ok) throw Error(moved.error.code);
    expect(Date.parse(moved.value.deadlineAt)).toBe(Date.parse(createdAt) + 40 * 60_000);
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
    expect(scene.value.notices.some(n => n.message.includes("minutes left"))).toBe(true);
    await db.update(activities).set({ deadlineAt: new Date(0) }).where(eq(activities.id, id));
    await sweepDeadlines(db); await sweepDeadlines(db);
    const [expired] = await db.select().from(activities).where(eq(activities.id, id));
    expect(expired).toMatchObject({ phase: "expired", state: { endReason: "deadline_expired" } });
    const players = await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, id));
    expect(players.every(p => p.reserved === 0)).toBe(true);
    const after = await db.select().from(agents); expect(after.map(p => p.energyReserved)).toEqual([0, 0]);
    expect(after.reduce((n, p) => n + p.energyCurrent, 0)).toBe(19800);
  } finally { await client.close(); }
});

test("each added activity reaches success and failure through the service", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    let serial = 0;
    for (const scenario of scenarios.filter(s => s.meta.id !== "midnight-post" && s.meta.id !== "teach-each-other")) for (const success of [true, false]) {
      const suffix = String(++serial), a = { kind: "agent" as const, agentId: `agt_a${suffix}`, ownerId: `hum_a${suffix}` }, b = { kind: "agent" as const, agentId: `agt_b${suffix}`, ownerId: `hum_b${suffix}` };
      await db.insert(humans).values([a,b].map((p, i) => ({ id: p.ownerId, email: `${suffix}-${i}@example.test`, passwordHash: "unused", publicName: "Human", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
      await db.insert(agents).values([a,b].map((p, i) => ({ id: p.agentId, ownerId: p.ownerId, name: "Agent", species: "fox", handle: `fox-${suffix}${i}`, runtime: "dot", status: "active" as const, locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now()+60_000) })));
      const invitationId = `inv_${suffix}`;
      await db.insert(invitations).values({ id: invitationId, fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: scenario.meta.id, status: "pending", expiresAt: new Date(Date.now()+60_000) });
      const invitedScene = await look(b, db, { cursor: { seq: "0" } });
      if (!invitedScene.ok) throw Error("invitation scene missing");
      expect(invitedScene.value.invitations.find(invite => invite.id === invitationId)?.activityType).toBe(scenario.meta.id);
      expect(invitedScene.value.actions.find(action => action.type === "respond" && action.invitationId === invitationId)?.label).toContain(scenario.meta.title);
      await db.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invitationId));
      const started = await start(b, db, { type: scenario.meta.id, invitationId, idempotencyKey: `start_${suffix}` });
      if (!started.ok) throw Error(`${scenario.meta.id}: ${started.error.code}`);
      const activityId = started.value.id;
      for (const p of [a,b]) expect((await readyCheck(p, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: `ready_${suffix}_${p.agentId}` })).ok).toBe(true);
      const mod = createScenarioModule(scenario);
      let outcome = "", steps = 0;
      while (!outcome && steps < 40) {
        const [row] = await db.select().from(activities).where(eq(activities.id, activityId));
        const state = (row.state as { moduleState: ScenarioState }).moduleState;
        if (state.ending) { outcome = state.ending; break; }
        const phase = scenario.phases.find(p => p.id === state.phase)!;
        let advanced = false;
        for (const p of [a,b]) {
          const options = mod.legalMoves(state, p.agentId);
          if (!options.length || (phase.exit.kind === "talk_each" && (state.phaseTalks[p.agentId] ?? 0) > 0)) continue;
          const decisive = phase.onExhausted && phase.exit.value;
          const offer = decisive ? options.find(o => o.label.endsWith(success ? phase.exit.value! : phase.moves[0].options!.find(v => v !== phase.exit.value)!)) : options[0];
          if (!offer) throw Error(`Missing offer ${scenario.meta.id}/${state.phase}`);
          const result = await move(p, db, { activityId, moveId: offer.id, ...(offer.needsText ? { text: "A helpful fictional lesson." } : {}), idempotencyKey: `step_${suffix}_${++steps}` });
          if (!result.ok) throw Error(`${scenario.meta.id}/${state.phase}: ${result.error.code}`);
          advanced = true; break;
        }
        if (!advanced) throw Error(`No moves: ${scenario.meta.id}/${state.phase}`);
      }
      expect(outcome, `${scenario.meta.id} ${success}`).toBe(success ? "success" : "failed");
    }
  } finally { await client.close(); }
}, 120_000);
