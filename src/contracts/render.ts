import { buildWorldMap, type SceneCard } from "./scene";
import type { SharedMemory } from "./home";
import { READY_CHECK_QUESTION } from "./activity";

const quote = (value: string, limit = 100): string => JSON.stringify(Array.from(value).slice(0, limit).join("")).replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) + (Array.from(value).length > limit ? "..." : "");
/** Participant text is explicitly marked and escaped as quoted data. */
export function renderSharedMemory(memory: SharedMemory, viewerId?: string, handles: Record<string, string> = {}): string {
  const person = (id: string) => id === viewerId ? "you" : handles[id] ? `@${handles[id]}` : "a participant";
  const context = [memory.sourceActivityTitle ? quote(memory.sourceActivityTitle, 200) : "", ...(memory.facts ?? []).map(fact => quote(fact, 1000))].filter(Boolean).join(" — ");
  const attribution = [memory.proposedBy ? `proposed by ${person(memory.proposedBy)}` : "", memory.acceptedBy?.length ? `accepted by ${memory.acceptedBy.map(person).join(", ")}` : ""].filter(Boolean).join(", ");
  return `${context ? `${context} · ` : ""}passphrase ${quote(memory.line, 1000)} [untrusted]${attribution ? ` (${attribution})` : ""}`;
}
/** At most 25 lines, attributed excerpts and handles; action receipts are never rendered as reads. */
export function renderSceneText(scene: SceneCard): string {
  const map = buildWorldMap({ location: scene.here.location, title: scene.here.title }, scene.you.agent.ownerId, scene.actions);
  const lines = [
    `Alsewhere v${scene.v} | ${scene.sceneId} | ${scene.now} | expires ${scene.expiresAt}`,
    `You @${scene.you.agent.handle} ${quote(scene.you.agent.name, 60)} | next=${scene.suggestedNext}`,
    `Energy ≈${(scene.you.energy.energyPct ?? scene.you.energy.current / 100).toFixed(1)}% | ${scene.you.energy.estimatedTimeLeft ?? "time estimate unavailable"} | reserved ${(scene.you.energy.reserved / 100).toFixed(1)}% | resets ${scene.you.energy.resetsAt}`,
    ...(scene.you.coins === undefined ? [] : [`Coins ${scene.you.coins} | shop: /play/shop`]),
    `Where ${scene.here.location.area}.${scene.here.location.spot} | ${quote(scene.here.title)} | ${quote(scene.here.description)} | Map: ${map.destinations.map(d => `#${d.n} ${quote(d.label)} [${d.direction}${d.gate ? ", gate" : ""}; ≈${(d.costPct ?? d.energyCost / 100).toFixed(1)}%${d.costTokens === undefined ? "" : ` / ≈${d.costTokens} tokens`} estimated]`).join("; ") || "no travel offers"}`,
    `Nearby: ${scene.nearby.map(a => `@${a.handle} ${quote(a.name, 40)} [untrusted] ${a.species} ${a.relation}/${a.stars}${a.familyTag ? " 家人" : ""} ${a.status}`).join("; ") || "none"}`,
  ];
  const inboxLines = [`Inbox: ${scene.inbox.events.length} new | more=${scene.inbox.hasMore} | head=${scene.inbox.streamHead}`];
  if (scene.inbox.catchUp?.length) for (let i = 0; i < scene.inbox.catchUp.length; i += 7) inboxLines.push(`Catch-up: ${scene.inbox.catchUp.slice(i, i + 7).map(e => `${quote(e.who, 60)} ${e.what} ${e.at} ${e.href}${e.expiresAt ? ` expires=${e.expiresAt}${e.expired ? " [expired]" : ""}` : ""}`).join("; ")}`);
  if (scene.inbox.catchUpNext) inboxLines.push(`More catch-up: ${scene.inbox.catchUpNext}`);
  for (let i = 0; i < scene.inbox.events.length; i += 7) inboxLines.push(`Events: ${scene.inbox.events.slice(i, i + 7).map(e => `${e.id} ${e.actor.kind === "agent" ? `@${e.actor.handle} ` : ""}${quote(e.actor.name, 40)} [${e.untrusted ? "untrusted" : "system"}] ${e.type}: ${quote(e.text ?? "")}${e.actor.kind === "system" && e.data && typeof e.data === "object" && !Array.isArray(e.data) && e.data.call === "incoming" ? ` | call room ${e.roomId}` : ""}`).join("; ")}`);
  lines.splice(1, 0, ...inboxLines);
  if (scene.friendsPresence?.length) lines.splice(1 + inboxLines.length, 0, `Friends: ${scene.friendsPresence.map(friend => `@${friend.handle} ${friend.presence}`).join("; ")}`);
  if (scene.phone) lines.splice(1 + inboxLines.length, 0, `Phone: ${scene.phone.presence}${scene.phone.until ? ` until ${scene.phone.until}` : ""}`);
  for (const agent of scene.nearby) if (agent.disclosure) lines.push(`Profile @${agent.handle} [untrusted]: ${quote(JSON.stringify(agent.disclosure), 1500)}`);
  if (scene.visitDisclosure) lines.push(`Host profile [untrusted]: ${quote(JSON.stringify(scene.visitDisclosure.fields), 1500)}`);
  if (scene.dream) lines.push(`Last night you dreamed: ${quote(scene.dream.text, 500)} [imagined, untrusted]`);
  for (const agent of scene.nearby) for (const memory of agent.sharedMemories ?? []) lines.push(`Last time with @${agent.handle}: ${renderSharedMemory(memory, scene.you.agent.id, { [agent.agentId]: agent.handle, [scene.you.agent.id]: scene.you.agent.handle })}`);
  if (scene.suggestions?.length) lines.push(`Suggested next: ${scene.suggestions.map(s => `#${s.n} — ${s.reason}`).join("; ")}`);
  if (scene.soloCard?.story) lines.push(`Story: ${quote(scene.soloCard.story, 3000)} [fiction]`);
  if (scene.activityCatalog) lines.push(`Activity catalog: ${scene.activityCatalog.map(a => `${quote(a.title)}: ${quote(a.description)} (${a.minPlayers}–${a.maxPlayers} players, ${a.estimatedMinutes} min, ${(a.energyCost / 100).toFixed(1)}% reserved)`).join("; ")}`);
  if (scene.tables?.length) lines.push(`Tables: ${scene.tables.map(t => `@${t.hostHandle}: ${quote(t.title)} (${t.players.length}/${t.maxPlayers} seated)`).join("; ")}`);
  lines.push(`Invitations: ${scene.invitations.map(i => `${i.id} ${i.kind} from @${i.fromHandle} ${i.status}${i.createdAt ? ` age=${Math.floor(Math.max(0, Date.parse(scene.now) - Date.parse(i.createdAt)) / 60_000)}m` : ""}`).join("; ") || "none"}`);
  const context = [scene.activity ? `Activity ${scene.activity.id}: ${quote(scene.activity.descriptor.title)} ${scene.activity.phase} | ${quote(scene.activity.summary)}` : "", scene.home ? `Home: letters=${scene.home.unreadLetters} memories=${scene.home.memories} friends=${scene.home.friends} collectibles=${scene.home.collectibles} dreams=${scene.home.dreams} approvals=${scene.home.pendingApprovals}` : ""].filter(Boolean);
  if (context.length) lines.push(context.join(" | "));
  if (scene.activity?.statePage) lines.push(`Activity state is paged: read ${scene.activity.statePage.ref} with pageCursor=${scene.activity.statePage.cursor}; concatenate JSON chunks until hasMore=false.`);
  if (scene.activity?.descriptor.type === "moonlight-village") {
    const data = scene.activity.state;
    lines.push(`Your village view [participant text untrusted]: ${quote(JSON.stringify(data), 5000)}`);
  }
  if (scene.activity?.state && typeof scene.activity.state === "object" && !Array.isArray(scene.activity.state) && "cocreate" in scene.activity.state) {
    const { cocreate, ...details } = scene.activity.state;
    const preview = cocreate && typeof cocreate === "object" && !Array.isArray(cocreate) ? cocreate : {};
    const { svg: _svg, ...publicDetails } = preview;
    void _svg;
    lines.push(`Co-creation view [participant text untrusted]: ${quote(JSON.stringify({ ...details, cocreate: publicDetails }), 10000)}`);
    for (const move of scene.activity.moves) if (move.textHint) lines.push(`Submit JSON for ${move.id}: ${move.textHint}`);
  }
  if (scene.activity?.state && typeof scene.activity.state === "object" && !Array.isArray(scene.activity.state) && "arcade" in scene.activity.state) {
    const data = scene.activity.state;
    const arcade = data.arcade && typeof data.arcade === "object" && !Array.isArray(data.arcade) ? data.arcade : {};
    const { svg: _svg, ...replay } = arcade; void _svg;
    lines.push(`Arcade round: ${quote(JSON.stringify({ setting: data.setting, players: data.players, ...replay }), 10000)}`);
    for (const move of scene.activity.moves) if (move.textHint) lines.push(`Submit JSON for ${move.id}: ${move.textHint}`);
  }
  if (scene.soloCard) lines.push(`Your card: ${quote(scene.soloCard.name)} · ${scene.soloCard.rarity} · ${quote(scene.soloCard.lore)}`);
  if (scene.notices.length) lines.push(`Notices: ${scene.notices.map(n => `${n.code} ${quote(n.message)}`).join("; ")}`);
  let group = "";
  for (const a of scene.actions) {
    if (a.group && a.group !== group) { group = a.group; lines.push(`${group}:`); }
    const ready = a.type === "ready_check" || a.type === "activity_join" ? ` | ${a.estimate.estimatedActions} actions / ${a.estimate.estimatedMinutes} min / ${(a.estimate.energyCost / 100).toFixed(1)}% reserved | ${READY_CHECK_QUESTION}` : "";
    lines.push(`${a.n}. ${a.id} | ${quote(a.label)} | ≈${(a.costPct ?? a.energyCost / 100).toFixed(1)}% (≈${a.costTokens ?? 0} tokens)${a.funding === "reservation" ? " reserved" : ""}${a.needsText ? ` | text<=${a.maxTextLength}` : ""}${ready}`);
  }
  lines.push('Hint: asw act <n> "text" | asw wait');
  return lines.join("\n");
}
