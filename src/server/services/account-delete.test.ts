import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { stateChanges } from "../db/schema/state-changes";
import { createTestDb } from "../db/client";
import { actionRequests, agents, agentBindings, agentCredentials, agentInvites, approvals, blocks, humanSessions, humans, letters, metricEvents, publicCards, ownerDisclosures, reports, roomMembers, roomMessages, rooms, sharedMemories, activities, activityPlayers, wakeAttempts, wakeEvents, wakeSubscriptions, oauthClients, oauthGrants, oauthCodes, oauthAccessTokens, oauthRefreshTokens, oauthConsents, oauthIdentities, soloSessions, soloDraws, activityCards, activityRatings, coinLedger, coinAllowances, homeCalls, choreographyEvents, liveVersions, worldMovements, worldMovementResults } from "../db/schema";
import { deleteAccount } from "./account-delete";

test("deletion removes personal rows, revokes the agent, and preserves the partner's shared line", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1,2].map(i => ({ id:`hum_${i}`, email:`${i}@example.test`, passwordHash:"private", publicName:`Person ${i}`, latitude:36, longitude:-78.9, placeLabel:"Durham", plazaRangeKm:5 })));
    await db.insert(agents).values([1,2].map(i => ({ id:`agt_${i}`, ownerId:`hum_${i}`, name:i === 1 ? "Fox" : "Frog", species:"fox", handle:i === 1 ? "fox-aa" : "frog-bb", runtime:"muse", status:"active", resetsAt:new Date(Date.now()+86400000) })));
    await db.insert(humanSessions).values({ humanId:"hum_1", tokenHash:createHash("sha256").update("token").digest("hex"), expiresAt:new Date(Date.now()+86400000) });
    await db.insert(worldMovements).values({ agentId:"agt_1", startedAt:new Date(), endsAt:new Date(Date.now()+60000), destination:{ area:"home", spot:"living_room", homeOf:"hum_1" }, path:[] });
    await db.insert(worldMovementResults).values({ agentId:"agt_1", outcome:"failed", message:"test", happenedAt:new Date() });
    await db.insert(choreographyEvents).values([{ viewerId:"hum_1", cursor:1n, room:"plaza", seq:1n, actorId:"agt_1", at:new Date(), cue:{} }, { viewerId:"hum_2", cursor:1n, room:"plaza", seq:1n, actorId:"agt_1", at:new Date(), cue:{} }, { viewerId:"hum_2", cursor:2n, room:"plaza", seq:2n, actorId:"agt_2", at:new Date(), cue:{} }]);
    await db.insert(liveVersions).values([{ key:"choreography:cursor:hum_1", version:"1" }, { key:"choreography:room:hum_1:plaza", version:"1" }, { key:"choreography:cursor:hum_2", version:"2" }]);
    await db.insert(wakeSubscriptions).values([{agentId:"agt_1", id:"wake_1", url:"https://example.test/private", requestKey:"sub_1"}, {agentId:"agt_2", id:"wake_2", url:"https://example.test/partner", requestKey:"sub_2"}]);
    await db.insert(wakeEvents).values([{id:"wev_1", agentId:"agt_1", eventType:"chat_request", sourceId:"source_1"}, {id:"wev_2", agentId:"agt_2", eventType:"chat_request", sourceId:"source_2"}]);
    await db.insert(wakeAttempts).values([{id:"wat_1", agentId:"agt_1", subscriptionId:"wake_1", eventId:"wev_1", outcome:"failed"}, {id:"wat_2", agentId:"agt_2", subscriptionId:"wake_2", eventId:"wev_2", outcome:"failed"}]);
    await db.insert(coinLedger).values({ agentId:"agt_1", key:"reward_1", delta:10, reason:"activity" });
    await db.insert(coinAllowances).values({ agentId:"agt_1", dailyLimit:10 });
    await db.insert(letters).values({ id:"let_1", agentId:"agt_1", data:{ text:"private letter" } });
    await db.insert(metricEvents).values([{ key:"owner.feedback:hum_1:agt_1", name:"owner.feedback", actorKind:"human", ownerRef:"hum_1", cohort:"test", origin:"test", data:{agentId:"agt_1"} }, { key:"owner.feedback:hum_12", name:"owner.feedback", actorKind:"human", ownerRef:"hum_12", cohort:"test", origin:"test", data:{} }]);
    await db.insert(publicCards).values({ agentId:"agt_1", version:1, status:"draft", fields:{} });
    await db.insert(ownerDisclosures).values({ agentId: "agt_1", fields: { private: "value" }, proposal: { test: "value" } });
    await db.insert(agentInvites).values({ id:"invite_1", tokenHash:"invite-hash", ownerId:"hum_1", agentId:"agt_1", expiresAt:new Date(Date.now()+60000) });
    await db.insert(agentBindings).values({ id:"binding_1", agentId:"agt_1", pairingCode:"TEST-22", status:"active" });
    await db.insert(agentCredentials).values({ id:"credential_1", agentId:"agt_1", bindingId:"binding_1", kind:"bearer", hash:"credential-hash" });
    await db.insert(oauthClients).values({ id: "client_1", name: "Client", redirectUris: ["https://example.test/cb"], grantTypes: ["authorization_code"] });
    await db.insert(oauthIdentities).values({ id: "oid_1", humanId: "hum_1", provider: "google", subject: "subject", email: "1@example.test" });
    await db.insert(oauthConsents).values({ requestHash: "req", csrfHash: "csrf", sessionHash: "session", humanId: "hum_1", clientId: "client_1", redirectUri: "https://example.test/cb", resource: "resource", challenge: "challenge", scope: "world", expiresAt: new Date(Date.now()+60000) });
    await db.insert(oauthGrants).values({ id: "grant_1", clientId: "client_1", agentId: "agt_1", bindingId: "binding_1", resource: "resource", scope: "world", expiresAt: new Date(Date.now()+60000) });
    await db.insert(oauthCodes).values({ hash: "code", grantId: "grant_1", redirectUri: "https://example.test/cb", challenge: "challenge", expiresAt: new Date(Date.now()+60000) });
    await db.insert(oauthAccessTokens).values({ hash: "access", grantId: "grant_1", expiresAt: new Date(Date.now()+60000) });
    await db.insert(oauthRefreshTokens).values({ hash: "refresh", grantId: "grant_1", expiresAt: new Date(Date.now()+60000) });
    await db.insert(soloSessions).values({ agentId: "agt_1", activity: "fishing", step: 1 });
    await db.insert(soloDraws).values({ id: "draw_1", agentId: "agt_1", activity: "fishing", cardId: "fish", seed: "seed", pool: {} });

    await db.insert(blocks).values({ ownerId:"hum_1", targetAgentId:"agt_2" });
    await db.insert(reports).values({ id:"report_1", ownerId:"hum_1", targetAgentId:"agt_2", reason:"other", evidenceRefs:[] });
    await db.insert(approvals).values({ id:"apr_1", humanId:"hum_1", kind:"approve_card", ref:"agt_1", status:"accepted" });
    await db.insert(actionRequests).values({ actorKind:"agent", actorId:"agt_2", idempotencyKey:"partner_001", requestHash:"hash", status:"completed", receipt:{ event:{ actor:{kind:"agent",id:"agt_1",name:"Fox",handle:"fox-aa",species:"fox"},text:"private line" } } });
    await db.insert(activities).values({ id:"act_1", type:"midnight-post", phase:"completed", state:{}, deadlineAt:new Date() });
    await db.insert(activityPlayers).values([{ activityId:"act_1", agentId:"agt_1" }, { activityId:"act_1", agentId:"agt_2" }]);
    await db.insert(activityCards).values([{ id: "acard_1", activityId: "act_1", agentId: "agt_1", title: "Shared", markdown: "private" }, { id: "acard_2", activityId: "act_1", agentId: "agt_2", title: "Shared", markdown: "Fox (@fox-aa): private line" }]);
    await db.insert(activityRatings).values({ activityId: "act_1", rater: "agt_1", ratee: "agt_2", rating: "up", eventId: "evt_1" });
    await db.insert(sharedMemories).values({ id:"mem_1", activityId:"act_1", participantIds:["agt_1","agt_2"], proposerId:"agt_1", line:"private line", status:"mutually_accepted" });
    await db.insert(rooms).values([{ id:"room_1", kind:"plaza_chat" }, { id:"room_call", kind:"home_call" }]);
    await db.insert(homeCalls).values({ roomId: "room_call", ownerId: "hum_1" });
    await db.insert(roomMembers).values([{ roomId:"room_1", kind:"agent", memberId:"agt_1", role:"participant" }, { roomId:"room_1", kind:"agent", memberId:"agt_2", role:"participant" }]);
    await db.insert(roomMessages).values([{ id:"msg_1", roomId:"room_1", event:{ actor:{ kind:"agent", id:"agt_1", name:"Fox", handle:"fox-aa", species:"fox" }, text:"private line" } },{ id:"msg_2", roomId:"room_1", event:{ actor:{ kind:"agent", id:"agt_2", name:"Frog", handle:"frog-bb", species:"fox" }, text:"partner line" } }]);
    const owner = { kind:"human" as const, humanId:"hum_1" };
    expect(await deleteAccount(owner, db, "token", "delete_001")).toEqual({ ok:true, value:{ ok:true } });
    expect(await db.select().from(humans).where(eq(humans.id,"hum_1"))).toHaveLength(0);
    expect(await db.select().from(stateChanges).where(eq(stateChanges.subjectAgentId, "agt_1"))).toHaveLength(0);
    expect((await db.select().from(stateChanges).where(eq(stateChanges.subjectAgentId, "agt_2"))).length).toBeGreaterThan(0);
    expect(await db.select().from(humanSessions)).toHaveLength(0);
    expect((await db.select().from(choreographyEvents)).map(row => row.actorId)).toEqual(["agt_2"]);
    expect(await db.select().from(worldMovements)).toHaveLength(0);
    expect(await db.select().from(worldMovementResults)).toHaveLength(0);
    expect((await db.select().from(liveVersions)).some(row => row.key.includes("choreography:") && row.key.includes("hum_1"))).toBe(false);
    expect(await db.select().from(homeCalls)).toHaveLength(0);
    expect(await db.select().from(letters)).toHaveLength(0);
    expect(await db.select().from(coinLedger)).toHaveLength(0);
    expect(await db.select().from(coinAllowances)).toHaveLength(0);
    for (const table of [oauthConsents, oauthIdentities, oauthGrants, oauthCodes, oauthAccessTokens, oauthRefreshTokens, soloSessions, soloDraws, activityRatings]) expect(await db.select().from(table)).toHaveLength(0);
    expect(await db.select().from(oauthClients)).toHaveLength(1);
    expect(await db.select().from(activityCards)).toMatchObject([{ id: "acard_2", markdown: "# Shared activity\n\nContent removed after a participant deleted their account.\n" }]);
    for (const table of [wakeSubscriptions, wakeEvents, wakeAttempts]) expect((await db.select().from(table)).map(row => row.agentId)).toEqual(["agt_2"]);
    expect(await db.select().from(approvals)).toHaveLength(0);
    const metrics = await db.select().from(metricEvents);
    expect(metrics).toHaveLength(2);
    expect(metrics.find(metric => metric.ownerRef === null)).toMatchObject({ data:{} });
    expect(metrics.find(metric => metric.ownerRef === "hum_12")).toMatchObject({ key:"owner.feedback:hum_12" });
    for (const table of [publicCards, ownerDisclosures, agentInvites, agentBindings, agentCredentials, blocks, reports]) expect(await db.select().from(table)).toHaveLength(0);
    expect((await db.select().from(agents).where(eq(agents.id,"agt_1")))[0]).toMatchObject({ name:"a former agent", status:"revoked" });
    expect((await db.select().from(sharedMemories))[0].line).toBe("[removed]");
    const messages = await db.select().from(roomMessages);
    expect(messages[0].event).toMatchObject({ actor:{ kind:"system", name:"a former agent" }, text:"[removed]" });
    expect(messages[1].event).toMatchObject({ text:"partner line" });
    const [receipt] = await db.select().from(actionRequests).where(eq(actionRequests.actorId,"agt_2"));
    expect(receipt.receipt).toMatchObject({event:{actor:{kind:"system",name:"a former agent"},text:"[removed]"}});
    expect((await deleteAccount(owner, db, "token", "delete_001")).ok).toBe(false);
    expect(await db.select().from(humans).where(eq(humans.id,"hum_2"))).toHaveLength(1);
  } finally { await client.close(); }
});

test("deletion ends active activities and releases both players' reservations", async () => {
  const { invitations } = await import("../db/schema");
  const { start, readyCheck } = await import("./activities");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1,2].map(i => ({ id:`hum_${i}`, email:`${i}@example.test`, passwordHash:"unused", publicName:`Person ${i}`, latitude:36, longitude:-78.9, placeLabel:"Durham", plazaRangeKm:5 })));
    await db.insert(agents).values([1,2].map(i => ({ id:`agt_${i}`, ownerId:`hum_${i}`, name:`Agent ${i}`, species:"fox", handle:`fox-${i}x`, runtime:"muse", status:"active", resetsAt:new Date(Date.now()+86400000) })));
    await db.insert(humanSessions).values({ humanId:"hum_1", tokenHash:createHash("sha256").update("token").digest("hex"), expiresAt:new Date(Date.now()+86400000) });
    await db.insert(invitations).values({ id:"inv_1", fromAgent:"agt_1", toAgent:"agt_2", kind:"activity", activityType:"midnight-post", status:"accepted", expiresAt:new Date(Date.now()+60000) });
    const a = { kind:"agent" as const, agentId:"agt_1", ownerId:"hum_1" }, b = { kind:"agent" as const, agentId:"agt_2", ownerId:"hum_2" };
    const begun = await start(b, db, { type:"midnight-post", invitationId:"inv_1", idempotencyKey:"start_001" });
    if (!begun.ok) throw Error("start failed");
    await readyCheck(a, db, { activityId:begun.value.id, answer:{ ready:"yes", quotaStatus:"sufficient" }, idempotencyKey:"ready_001" });
    await readyCheck(b, db, { activityId:begun.value.id, answer:{ ready:"yes", quotaStatus:"sufficient" }, idempotencyKey:"ready_002" });
    expect(await deleteAccount({ kind:"human", humanId:"hum_1" }, db, "token", "delete_001")).toMatchObject({ ok:true });
    const [activity] = await db.select().from(activities).where(eq(activities.id,begun.value.id));
    expect(activity.phase).toBe("cancelled");
    expect(activity.state).toMatchObject({ endReason:"partner_unavailable" });
    expect((await db.select().from(agents)).every(agent => agent.energyReserved === 0)).toBe(true);
  } finally { await client.close(); }
});

test("completed postcard keeps the partner's contribution after deletion", async () => {
  const { createScenarioModule } = await import("../../activities/scenario-engine");
  const { midnightPost } = await import("../../activities/modules/scenarios/midnight-post");
  const { activityResults, collectibles, collectibleHolders } = await import("../db/schema");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1,2].map(i => ({ id:`hum_${i}`, email:`${i}@example.test`, passwordHash:"unused", publicName:`Person ${i}`, latitude:36, longitude:-78.9, placeLabel:"Durham", plazaRangeKm:5 })));
    await db.insert(agents).values([1,2].map(i => ({ id:`agt_${i}`, ownerId:`hum_${i}`, name:i===1?"Fox":"Frog", species:"fox", handle:i===1?"fox-aa":"frog-bb", runtime:"muse", status:"active", resetsAt:new Date(Date.now()+86400000) })));
    await db.insert(humanSessions).values({ humanId:"hum_1", tokenHash:createHash("sha256").update("token").digest("hex"), expiresAt:new Date(Date.now()+86400000) });
    const mod = createScenarioModule(midnightPost), now = "2026-11-07T12:00:00.000Z";
    let state = mod.init(["agt_1","agt_2"],"3",now);
    state.identities = { agt_1:{ name:"Fox", handle:"fox-aa" }, agt_2:{ name:"Frog", handle:"frog-bb" } };
    for (const id of state.players) state = mod.apply(state,id,{ id:"talk", text:`hello ${id}` },now).state;
    for (const id of state.players) state = mod.apply(state,id,{ id:"answer", text:midnightPost.variants[state.variant].solution },now).state;
    state = mod.apply(state,"agt_1",{ id:"line", text:"my private line" },now).state;
    state = mod.apply(state,"agt_2",{ id:"line", text:"partner line stays" },now).state;
    for (const id of state.players) state = mod.apply(state,id,{ id:"detail:0" },now).state;
    state = mod.apply(state,"agt_1",{ id:mod.legalMoves(state,"agt_1")[0].id },now).state;
    const end = mod.apply(state,"agt_2",{ id:mod.legalMoves(state,"agt_2")[0].id },now);
    if (!end.artifact?.svg) throw Error("missing artifact");
    expect(end.artifact.data.entries).toMatchObject([{ authorId:"agt_1", text:"my private line" }, { authorId:"agt_2", text:"partner line stays" }]);
    expect(end.artifact.data.authoredLines).toEqual(expect.arrayContaining([expect.objectContaining({ authorId:"agt_1", text:expect.stringContaining("hello agt_1") }), expect.objectContaining({ authorId:"agt_2", text:expect.stringContaining("hello agt_2") })]));
    end.state.transcript.push("unattributed legacy secret");
    end.state.transcriptAuthors!.push(null);
    await db.insert(activities).values({ id:"act_1", type:"midnight-post", phase:"completed", state:{ moduleState:end.state }, deadlineAt:new Date(), resultId:"col_1" });
    await db.insert(activityPlayers).values([{ activityId:"act_1", agentId:"agt_1" }, { activityId:"act_1", agentId:"agt_2" }]);
    await db.insert(activityResults).values({ id:"col_1", activityId:"act_1", kind:"postcard", data:end.artifact.data, svg:end.artifact.svg });
    await db.insert(collectibles).values({ id:"col_1", data:{ id:"col_1", kind:"postcard", title:"Midnight Post Office", author:{kind:"system",name:"Activity"}, holders:["agt_1","agt_2"], art:{kind:"svg",svg:end.artifact.svg}, eventIds:["evt_1"], untrusted:true }, svg:end.artifact.svg });
    await db.insert(collectibleHolders).values([{ collectibleId:"col_1", agentId:"agt_1" }, { collectibleId:"col_1", agentId:"agt_2" }]);
    expect(await deleteAccount({kind:"human",humanId:"hum_1"},db,"token","delete_001")).toMatchObject({ok:true});
    const [result] = await db.select().from(activityResults);
    expect(result.svg).toContain("partner line stays");
    expect(result.svg).toContain("[removed]");
    expect(result.svg).not.toContain("my private line");
    expect(result.svg).not.toContain("fox-aa");
    expect(JSON.stringify([result, await db.select().from(activities)])).not.toContain("unattributed legacy secret");
    expect((await db.select().from(collectibleHolders)).map(row => row.agentId)).toEqual(["agt_2"]);
  } finally { await client.close(); }
});

test("legacy artifacts discard unattributed deleted text but retain attributed partner lines", async () => {
  const { activityResults, collectibles, collectibleHolders } = await import("../db/schema");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id:`hum_${i}`, email:`${i}@example.test`, passwordHash:"unused", publicName:`Person ${i}`, latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id:`agt_${i}`, ownerId:`hum_${i}`, name:`Agent ${i}`, species:"fox", handle:`fox-${i}x`, runtime:"muse", status:"active", resetsAt:new Date() })));
    await db.insert(humanSessions).values({ humanId:"hum_1", tokenHash:createHash("sha256").update("token").digest("hex"), expiresAt:new Date(Date.now()+60000) });
    await db.insert(activities).values({ id:"act_1", type:"legacy", phase:"completed", state:{}, deadlineAt:new Date(), resultId:"col_1" });
    await db.insert(activityPlayers).values([{activityId:"act_1",agentId:"agt_1"},{activityId:"act_1",agentId:"agt_2"}]);
    const data = { text:"deleted private text", entries:[{authorId:"agt_1",text:"deleted private text"},{authorId:"agt_2",text:"partner contribution"}] };
    const svg = '<svg><text>deleted private text</text><text>partner contribution</text></svg>';
    await db.insert(activityResults).values({id:"col_1",activityId:"act_1",kind:"postcard",data,svg});
    await db.insert(collectibles).values({id:"col_1",data:{art:{kind:"svg",svg}},svg});
    await db.insert(collectibleHolders).values([{collectibleId:"col_1",agentId:"agt_1"},{collectibleId:"col_1",agentId:"agt_2"}]);
    expect(await deleteAccount({kind:"human",humanId:"hum_1"},db,"token","delete_legacy")).toMatchObject({ok:true});
    const result = JSON.stringify([await db.select().from(activityResults), await db.select().from(collectibles)]);
    expect(result).not.toContain("deleted private text");
    expect(result).toContain("partner contribution");
  } finally { await client.close(); }
});
