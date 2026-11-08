import { arcadePreview, isArcadeState } from "../../activities/arcade";
import { cocreatePacks, cocreatePreview, isCocreateState } from "../../activities/cocreate";
import type { CocreatePreview } from "../../contracts/cocreate";
import { and, desc, eq, gt, inArray, or } from "drizzle-orm";
import { activityModules, scenarios } from "../../activities/modules";
import { ACTION_ENERGY_COSTS, apiError, type Principal } from "../../contracts";
import { activities, activityPlayers, agents, humans, collectibles, collectibleHolders } from "../db/schema";
import { getPlazaView } from "./plaza";
import { disclosureGuard } from "./owner-disclosure";
import { soloPlaces } from "./solo";
import type { Db } from "./types";
import { spectatorCounts } from "./spectators";
import { publicActivityState, type PublicMove, type PublicVote } from "./spectator-projection";

export const roomCatalog = activityModules.map(module => ({
  ...module.descriptor,
  energyCost: module.descriptor.energyCost * ACTION_ENERGY_COSTS.activity_move,
  description: scenarios.find(s => s.meta.id === module.descriptor.type)?.meta.pitch ?? cocreatePacks.find(p => p.id === module.descriptor.type)?.description ?? (module.descriptor.type.startsWith("arcade-") ? "Choose a strategy and watch a seeded arcade round." : "A group game under the moonlight."),
}));
export const quietCornerActivities = Object.entries(soloPlaces).filter(([spot]) => !["kitchen", "bathroom", "living_room"].includes(spot)).flatMap(([spot, places]) => places.map(place => ({
  type: place.activity, title: place.activity.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" "),
  place: place.name, spot, description: place.label, energyCost: ACTION_ENERGY_COSTS.solo_start,
})));
export function stationFor(type: string): "post_office" | "classroom" | "game_tables" | "quiet_corners" {
  if (type === "midnight-post") return "post_office";
  if (type === "firefly-class" || type === "tutoring-room" || type === "paper-airplane") return "classroom";
  return "game_tables";
}
/** Project public seating and explicitly shared co-creation canvases after Plaza visibility. */
export async function getActivityRoomView(principal: Principal, db: Db) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const plaza = await getPlazaView(principal, db);
  if (!plaza.ok) return plaza;
  const visible = new Map(plaza.value.agents.map(a => [a.agentId, a]));
  const rows = await db.select().from(agents).where(eq(agents.status, "active"));
  const owners = await db.select({ id: humans.id, spectatorLinesAllowed: humans.spectatorLinesAllowed }).from(humans);
  const ownerConsent = new Map(owners.map(owner => [owner.id, owner.spectatorLinesAllowed]));
  const agentOwners = new Map(rows.map(agent => [agent.id, agent.ownerId]));
  const own = new Set(rows.filter(a => a.ownerId === principal.humanId).map(a => a.id));
  const inRoom = new Set(rows.filter(a => a.locationArea === "activity" && a.locationSpot === "lobby").map(a => a.id));
  // Retain recent results for thirty minutes after their last deadline, without exposing old sessions indefinitely.
  const running = await db.select().from(activities).where(or(and(inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"]), gt(activities.deadlineAt, new Date())), and(inArray(activities.phase, ["completed", "expired", "cancelled"]), gt(activities.deadlineAt, new Date(Date.now() - 30 * 60_000)))));
  const counts = await spectatorCounts(db, running.map(activity => activity.id));
  const sessions: { id: string; type: string; title: string; station: ReturnType<typeof stationFor>; phase: string; seats: number; maxSeats: number; participants: string[]; linesAllowed: boolean; lines: string[]; watchers: number; place?: string; stage?: string; moves: PublicMove[]; votes: PublicVote[]; result?: string; canvas?: CocreatePreview }[] = [];
  for (const activity of running) {
    const state = activity.state as { moduleState?: unknown; roomOrigin?: boolean; location?: { area: string; spot: string }; table?: { area: string; spot: string } };
    const members = await db.select({ id: activityPlayers.agentId }).from(activityPlayers).where(eq(activityPlayers.activityId, activity.id));
    const spec = roomCatalog.find(item => item.type === activity.type);
    for (const member of members) if (own.has(member.id)) inRoom.add(member.id);
    if (!spec || !members.length || members.some(m => !visible.has(m.id))) continue;
    for (const member of members) inRoom.add(member.id);
    const moduleState = state.moduleState && typeof state.moduleState === "object" ? state.moduleState as { transcript?: unknown } : {};
    const submittedText = isCocreateState(state.moduleState) ? state.moduleState.cocreate.submissions.flatMap(round => Object.values(round).flatMap(contribution => [contribution.caption ?? "", ...(contribution.steps ?? []), ...(contribution.operations ?? []).flatMap(op => op.type === "text" ? [op.text] : [])])) : [];
    const publicText = [...(Array.isArray(moduleState.transcript) ? moduleState.transcript.filter((line): line is string => typeof line === "string") : []), ...submittedText].join("\n");
    const consent = members.every(member => ownerConsent.get(agentOwners.get(member.id) ?? "") === true);
    const restricted = consent && !!publicText && (await Promise.all(members.map(member => disclosureGuard(db, member.id, publicText, activity.roomId ?? "", [])))).some(Boolean);
    const linesAllowed = consent && !restricted;
    const lines = linesAllowed && Array.isArray(moduleState.transcript) ? moduleState.transcript.filter((line): line is string => typeof line === "string" && line.length <= 1000).slice(-100) : [];
    const origin = state.location ?? state.table ?? (state.roomOrigin ? { area: "activity", spot: "lobby" } : undefined);
    const place = origin?.area === "activity" && origin.spot === "lobby" ? "activity_room" : origin?.area === "plaza" && origin.spot.startsWith("place_") ? origin.spot.slice(6) : undefined;
    const publicState = publicActivityState(activity.type, state.moduleState, new Map(members.map(member => [member.id, visible.get(member.id)!.handle])), activity.phase);
    if (["cancelled", "expired"].includes(activity.phase)) publicState.result = activity.phase === "expired" ? "Activity expired." : "Activity ended early.";
    sessions.push({ id: activity.id, type: spec.type, title: spec.title, station: stationFor(spec.type), phase: activity.phase, seats: members.length, maxSeats: spec.maxPlayers, participants: members.map(m => m.id), linesAllowed, lines, watchers: counts.get(activity.id) ?? 0, ...(place ? { place } : {}), ...publicState, ...(isCocreateState(state.moduleState) ? { canvas: cocreatePreview(state.moduleState, linesAllowed) } : isArcadeState(state.moduleState) ? { canvas: (({ replay: _replay, replayRound: _replayRound, teamCatches: _teamCatches, ...canvas }) => { void _replay; void _replayRound; void _teamCatches; return canvas; })(arcadePreview({ ...state.moduleState, arcade: { ...state.moduleState.arcade, looks: Object.fromEntries(members.map(m => [m.id, visible.get(m.id)?.petLook ?? null])) } })) } : {}) });
  }
  const keepsakeRows = own.size ? await db.select({ id: collectibles.id, data: collectibles.data }).from(collectibles).innerJoin(collectibleHolders, eq(collectibleHolders.collectibleId, collectibles.id)).where(inArray(collectibleHolders.agentId, [...own])).orderBy(desc(collectibles.createdAt)).limit(6) : [];
  const keepsakes = keepsakeRows.map(row => ({ id: row.id, kind: (row.data as { kind?: string }).kind === "postcard" ? "postcard" : "keepsake" }));
  return { ok: true as const, value: { keepsakes, agents: [...visible.values()].filter(a => inRoom.has(a.agentId)).map(a => ({ agentId: a.agentId, handle: a.handle, species: a.species, petLook: a.petLook, own: own.has(a.agentId), x: a.x, y: a.y })), sessions, catalog: roomCatalog, soloActivities: quietCornerActivities } };
}
