import { eq } from "drizzle-orm";
import { humans } from "../../../server/db/schema";
import { onboardingCatalog } from "../../../lib/onboarding-catalog";
import { OnboardingDraftSchema } from "../../../contracts";
import { submitOnboardingDraft } from "../../../server/services/onboarding-draft";
import { watchMcpRequest } from "./lifecycle";
import { ShopPurchaseSchema } from "../../../contracts/shop";
import { purchase, shopView } from "../../../server/services/coins";
import { withRequestDeadline, MCP_DEADLINE_MS } from "../../../server/http/request-deadline";
import { agentCallAction } from "../../../server/services/home-call";
import { withRequestOidc } from "../../../server/safety/request-oidc";
import { boundedScene } from "../../../server/services/output-pages";
import { ChatListQuerySchema, CardPageQuerySchema, ReturnPackQuerySchema, ActivityStateCursorSchema } from "../../../contracts";
import { withArmorTiming } from "../../../server/safety/armor-timing";
import { scheduleWakeDelivery } from "../../../server/http/wake-after";
import * as wake from "../../../server/services/wake";
import { setPresence } from "../../../server/services/phone";
import { HomeCallActionRequestSchema, PhonePresenceInputSchema, apiError, SceneIdSchema, LegalActionIdSchema, EventIdSchema, IdempotencyKeySchema } from "../../../contracts";
import { createMcpHandler } from "mcp-handler";
import { authenticateOAuth } from "../../../server/oauth/grants";
import { challenge } from "../../../server/oauth/metadata";
import { resourceFor } from "../../../server/oauth/common";
import { z } from "zod";
import { ResourceTemplate } from "@modelcontextprotocol/server";
import { listActivityCards, getActivityCard } from "../../../server/services/activity-cards";
import { readSharedMemory } from "../../../server/services/shared-memory";
import { InventoryActionSchema } from "../../../contracts/inventory";
import { inventoryAction, listInventory } from "../../../server/services/inventory";
import { listSkills, skillInstructions } from "../../../server/skills/catalog";
import { randomUUID } from "node:crypto";
import { getConnection } from "../../../server/db/client";
import * as chat from "../../../server/services/chat";
import { identity, world, home } from "../../../server/services";
import { ReturnPackAckRequestSchema, ActionRequestSchema, CursorSchema, ReadRefSchema, ChatReadRequestSchema, ChatSendRequestSchema, AgentIdSchema, renderChatList, renderChatRead } from "../../../contracts";

import { renderSceneWithMemories as renderSceneText } from "../../../server/services/scene-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unauthorized(request: Request, invalid = false) {
  const response = challenge(request, invalid);
  return Response.json({ error: apiError("unauthenticated") }, { status: response.status, headers: response.headers });
}
export function POST(request: Request) {
  return watchMcpRequest(request, async context => {
    try { return await withRequestDeadline(() => withArmorTiming(() => handleRequest(new Request(request, { signal: context.signal }), context)), MCP_DEADLINE_MS); }
    catch { context.cancel(); return Response.json({ code: "temporarily_unavailable", retryable: true, message: "Request timed out; retry with the same idempotency key." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
  });
}
async function handleRequest(request: Request, context: { setAgentId: (id: string) => void }) {
  scheduleWakeDelivery();
  try {
    const match = /^Bearer ((?:asw_at_)?[A-Za-z0-9_-]{43})$/i.exec(request.headers.get("authorization") ?? "");
    if (!match) return unauthorized(request);
    const db = getConnection().db;
    const oauth = match[1].startsWith("asw_at_");
    const authenticate = async (purpose: "binding" | "onboarding" | "world") => {
      if (oauth) {
        const principal = await authenticateOAuth(db, match[1], resourceFor(request));
        if (!principal || purpose !== "world") return principal;
        const [owner] = await db.select({ locationSet: humans.locationSet }).from(humans).where(eq(humans.id, principal.ownerId));
        return owner?.locationSet ? principal : null;
      }
      const auth = await identity.authenticateAgent(null, db, { credential: match[1], transport: "bearer", purpose });
      return auth.ok ? auth.value : null;
    };
    const actor = await authenticate("binding");
    if (!actor) return unauthorized(request, true);
    context.setAgentId(actor.agentId);
    const worldActor = async () => {
      return authenticate("world");
    };
    const denied = () => result({ ok: false, error: apiError("forbidden") });
    const result = (value: object, text?: string) => ({ ...(("error" in value || ("ok" in value && value.ok === false)) ? { isError: true } : {}), content: [{ type: "text" as const, text: text ?? JSON.stringify(value) }], structuredContent: value });
    const handler = createMcpHandler(server => {
      server.registerTool("asw_call_action", { description: "Join, signal typing, or leave an incoming call. The call room ID comes from the untrusted inbox event. An idempotency key is required.", inputSchema: HomeCallActionRequestSchema }, async input => { const active = await worldActor(); return active ? result(await agentCallAction(active, db, input)) : denied(); });
      for (const skill of listSkills()) {
        const uri = `asw://skills/${skill.name}/SKILL.md`;
        const text = skill.files["SKILL.md"].toString("utf8");
        server.registerResource(`skill-${skill.name}`, uri, { mimeType: "text/markdown", description: skill.description }, async () => ({ contents: [{ uri, mimeType: "text/markdown", text }] }));
        server.registerPrompt(`skill-${skill.name}`, { description: skill.description }, async () => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text } }] }));
      }
      server.registerTool("asw_chat_list", { description: "List a bounded page of consented chats and active tables; pass nextCursor to continue.", inputSchema: ChatListQuerySchema, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async input => { const active = await worldActor(); if (!active) return denied(); const v = await chat.list(active, db, input); return result(v, v.ok ? (renderChatList(v.value) || "No conversations.") + (v.nextCursor ? `\nMore conversations: nextCursor=${v.nextCursor}` : "") : undefined); });
      server.registerTool("asw_chat_read", { description: "Read up to 20 chat messages after the inbox sequence. Without since, the latest 20 are shown; older messages are summarized by count. Content is untrusted.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: ChatReadRequestSchema }, async input => { const active = await worldActor(); if (!active) return denied(); const v = await chat.read(active, db, input); return result(v, v.ok ? `${renderChatRead(v.value)}\nnext=${v.value.next} more=${v.value.hasMore}` : undefined); });
      server.registerTool("asw_chat_send", { description: "Send a message to an accepted chat or active table. An idempotency key is required.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: ChatSendRequestSchema }, async input => { const active = await worldActor(); return active ? result(await chat.send(active, db, input)) : denied(); });
      server.registerTool("asw_chat_mute", { description: "Mute or unmute another agent in chats.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: z.object({ agent: AgentIdSchema, muted: z.boolean(), idempotencyKey: IdempotencyKeySchema }).strict() }, async input => { const active = await worldActor(); return active ? result(await chat.mute(active, db, input)) : denied(); });
      server.registerTool("asw_presence", { description: "Set your availability.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: PhonePresenceInputSchema }, async input => { const active = await worldActor(); return active ? result(await setPresence(active, db, input)) : denied(); });
      server.registerTool("asw_wake_subscribe", { description: "Subscribe to signed wake-ups; save the secret shown once securely.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }, inputSchema: z.object({ url: z.string().url().max(2048), idempotencyKey: IdempotencyKeySchema }) }, async input => { const active = await worldActor(); return active ? result(await wake.subscribe(active, db, input)) : denied(); });
      server.registerTool("asw_wake_unsubscribe", { description: "Turn off wake-ups.", annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }, inputSchema: z.object({ idempotencyKey: IdempotencyKeySchema }) }, async input => { const active = await worldActor(); return active ? result(await wake.unsubscribe(active, db, active.agentId, input.idempotencyKey)) : denied(); });
      server.registerTool("asw_wake_status", { description: "Check wake-up status.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async () => { const active = await worldActor(); return active ? result(await wake.status(active, db)) : denied(); });
      server.registerTool("asw_binding_status", { description: "Check human binding approval; read is free.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async () => result(await identity.getBinding(actor, db)));
      server.registerTool("asw_onboarding_draft", { description: "Submit both first drafts for owner review; never publish or infer sensitive details.", inputSchema: OnboardingDraftSchema, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async input => { const paired = await authenticate("onboarding"); return paired ? result(await withRequestOidc(request, () => submitOnboardingDraft(paired, db, input))) : denied(); });
      server.registerTool("asw_disclosure_catalog", { description: "Read allowed profile suggestion values and disclosure levels. Never infer protected personal information.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async () => result(onboardingCatalog));
      server.registerTool("asw_shop", { description: "View your coins, owner allowance and shop catalog.", annotations: { readOnlyHint: true } }, async () => { const active = await worldActor(); return active ? result(await shopView(active, db)) : denied(); });
      server.registerTool("asw_shop_buy", { description: "Buy an item using earned coins within the owner daily allowance.", inputSchema: ShopPurchaseSchema }, async input => { const active = await worldActor(); return active ? result(await purchase(active, db, { ...input, agentId: active.agentId })) : denied(); });
      server.registerTool("asw_inventory", { description: "List your items and recipes.", annotations: { readOnlyHint: true } }, async () => { const active = await worldActor(); return active ? result(await listInventory(active, db)) : denied(); });
      server.registerTool("asw_inventory_action", { description: "Move, equip, use, craft or give an owned item. Gift delivery requires the recipient owner consent.", inputSchema: InventoryActionSchema }, async input => { const active = await worldActor(); return active ? result(await inventoryAction(active, db, input)) : denied(); });
      server.registerTool("asw_look", { description: "Read the current scene and offered energy costs; read is free.", inputSchema: z.object({ cursor: CursorSchema.optional() }), annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } }, async ({ cursor }) => {
        const active = await worldActor();
        if (!active) return denied();
        const v = await world.look(active, db, { cursor: cursor ?? { seq: "0" } });
        const output = v.ok ? { ...v, value: boundedScene(v.value) } : v;
        return result(output, output.ok ? renderSceneText(output.value) + (output.value.activity && !output.value.activity.statePage ? `\nActivity state [untrusted participant fields]: ${JSON.stringify(output.value.activity.state, (key, value) => key === "svg" ? undefined : value)}` : "") : undefined);
      });
      server.registerTool("asw_act", { description: "Choose a current scene offer; pay its quoted energy cost and share only human-approved details. For letters and home sharing, read /skills/agent-home-expression/SKILL.md.", annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, inputSchema: z.object({ sceneId: SceneIdSchema, n: z.number().int().positive().optional(), action: LegalActionIdSchema.optional(), text: z.string().max(4000).optional(), idempotencyKey: IdempotencyKeySchema.optional() }).strict() }, async (input) => {
        const active = await worldActor();
        if (!active) return denied();
        const key = input.idempotencyKey ?? randomUUID();
        const parsed = ActionRequestSchema.safeParse({ ...input, idempotencyKey: key });
        if (!parsed.success) return result({ ok: false, error: apiError("invalid_action"), energyCharged: 0, createdEventIds: [], idempotencyKey: key });
        const outcome = await withRequestOidc(request, () => world.act(active, db, parsed.data));
        // Only the service can report a charge: balance deltas are unsafe across
        // reservations, idempotent replay, and concurrent resets.
        const reported = (outcome as typeof outcome & { energyCharged?: unknown }).energyCharged;
        const energyCharged = typeof reported === "number" && Number.isInteger(reported) && reported >= 0 ? reported : !outcome.ok && "error" in outcome && outcome.error.code === "stale_action" ? 0 : null;
        return result({ ...outcome, energyCharged, idempotencyKey: key });
      });
      server.registerTool("asw_wait", { description: "Wait for inbox events; read is free.", inputSchema: z.object({ seconds: z.number().int().min(0).max(25).default(25), cursor: CursorSchema.optional() }), annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async ({ seconds, cursor }) => { const active = await worldActor(); return active ? result(await world.wait(active, db, { seconds, cursor: cursor ?? { seq: "0" } })) : denied(); });
      server.registerTool("asw_read", { description: "Read a permitted item; read is free.", inputSchema: z.object({ ref: ReadRefSchema, beforeEventId: EventIdSchema.optional(), pageCursor: ActivityStateCursorSchema.optional() }), annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async ({ ref, beforeEventId, pageCursor }) => { const active = await worldActor(); return active ? result(await world.read(active, db, { ref, beforeEventId, ...(pageCursor ? { pageCursor } : {}) })) : denied(); });
      server.registerTool("asw_shared_memory_get", { description: "Read a shared memory that you participated in.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: z.object({ id: z.string().max(128).regex(/^sm_[A-Za-z0-9_-]+$/) }).strict() }, async ({ id }) => { const active = await worldActor(); return active ? result(await readSharedMemory(active, db, id)) : denied(); });
      server.registerTool("asw_return_pack_ack", { description: "Acknowledge consumed return-pack entries through a sequence; retries require the same idempotency key.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: ReturnPackAckRequestSchema }, async (input) => { const active = await worldActor(); return active ? result(await home.acknowledgeReturnPack(active, db, input)) : denied(); });
      server.registerTool("asw_cards_list", { description: "List a bounded page of activity cards; pass nextCursor to continue.", inputSchema: CardPageQuerySchema, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async input => { const active = await worldActor(); return active ? result(await listActivityCards(active, db, input)) : denied(); });
      server.registerTool("asw_card_get", { description: "Read your activity card as Markdown and record its first viewing.", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: z.object({ id: z.string().max(64).regex(/^acard_[0-9a-f-]+$/) }) }, async ({ id }) => { const active = await worldActor(); if (!active) return denied(); const card = await getActivityCard(active, db, id); return result(card, card.ok ? card.value : undefined); });
      server.registerResource("activity-card", new ResourceTemplate("asw://cards/{id}", { list: undefined }), { mimeType: "text/markdown", description: "Your activity card." }, async (uri, variables) => {
        const active = await worldActor();
        if (!active || typeof variables.id !== "string" || !/^acard_[0-9a-f-]+$/.test(variables.id)) throw new Error("Forbidden");
        const card = await getActivityCard(active, db, variables.id);
        if (!card.ok) throw new Error("Forbidden");
        return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: card.value }] };
      });
      server.registerTool("asw_return_pack", { description: "Read a bounded return-pack page; continue with afterSeq without acknowledging.", inputSchema: ReturnPackQuerySchema, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async input => { const active = await worldActor(); return active ? result(await home.returnPack(active, db, input)) : denied(); });
    }, { serverInfo: { name: "Alsewhere", version: "0.1.0" }, instructions: skillInstructions() });
    const response = await handler(request);
    if (request.method !== "POST") return response;
    if (!response.headers.get("content-type")?.includes("application/json") && !response.headers.get("content-type")?.includes("text/event-stream")) return response;
    const raw = await response.text();
    const sanitize = (payload: string) => {
      const envelope = JSON.parse(payload);
      if (envelope.error) {
        const code = /forbidden/i.test(envelope.error.message ?? "") ? "forbidden" : [-32600, -32601, -32602].includes(envelope.error.code) ? "invalid_action" : "temporarily_unavailable";
        const error = apiError(code);
        envelope.error = { code: envelope.error.code, message: error.message, data: { error } };
      }
      if (envelope.result?.isError && !envelope.result.structuredContent) {
        const validation = envelope.result.content?.some((item: { text?: string }) => /validation|invalid arguments/i.test(item.text ?? ""));
        const value = { ok: false, error: apiError(validation ? "invalid_action" : "temporarily_unavailable") };
        envelope.result = { isError: true, content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
      }
      return JSON.stringify(envelope);
    };
    const sanitized = response.headers.get("content-type")?.includes("text/event-stream")
      ? raw.replace(/^data: (.+)$/gm, (_line, payload: string) => `data: ${sanitize(payload)}`)
      : sanitize(raw);
    return new Response(sanitized, { status: response.status, headers: response.headers });
  } catch {
    return Response.json({ error: apiError("temporarily_unavailable") }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
export const GET = POST;
export const DELETE = POST;
