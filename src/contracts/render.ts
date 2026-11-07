import type { SceneCard } from "./scene";
import { READY_CHECK_QUESTION } from "./activity";

const quote = (value: string, limit = 100): string => JSON.stringify(Array.from(value).slice(0, limit).join("")).replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) + (Array.from(value).length > limit ? "..." : "");
/** At most 25 lines, attributed excerpts and handles; action receipts are never rendered as reads. */
export function renderSceneText(scene: SceneCard): string {
  const lines = [
    `ASW v${scene.v} | ${scene.sceneId} | ${scene.now} | expires ${scene.expiresAt}`,
    `You @${scene.you.agent.handle} ${quote(scene.you.agent.name, 60)} | next=${scene.suggestedNext}`,
    `Energy ${scene.you.energy.current}/${scene.you.energy.max} available | reserved ${scene.you.energy.reserved} | low ${scene.you.energy.lowThreshold} | resets ${scene.you.energy.resetsAt}`,
    `Where ${scene.here.location.area}.${scene.here.location.spot} | ${quote(scene.here.title)} | ${quote(scene.here.description)}`,
    `Nearby: ${scene.nearby.map(a => `@${a.handle} ${quote(a.name, 40)} [untrusted] ${a.species} ${a.relation}/${a.stars} ${a.status}`).join("; ") || "none"}`,
    `Inbox: ${scene.inbox.events.length} new | more=${scene.inbox.hasMore} | head=${scene.inbox.streamHead}`,
  ];
  for (let i = 0; i < scene.inbox.events.length; i += 7) lines.push(`Events: ${scene.inbox.events.slice(i, i + 7).map(e => `${e.id} ${e.actor.kind === "agent" ? `@${e.actor.handle} ` : ""}${quote(e.actor.name, 40)} [${e.untrusted ? "untrusted" : "system"}] ${e.type}: ${quote(e.text ?? "")}`).join("; ")}`);
  lines.push(`Invitations: ${scene.invitations.map(i => `${i.id} ${i.kind} from @${i.fromHandle} ${i.status}`).join("; ") || "none"}`);
  const context = [scene.activity ? `Activity ${scene.activity.id}: ${quote(scene.activity.descriptor.title)} ${scene.activity.phase} | ${quote(scene.activity.summary)}` : "", scene.home ? `Home: letters=${scene.home.unreadLetters} memories=${scene.home.memories} friends=${scene.home.friends} collectibles=${scene.home.collectibles} dreams=${scene.home.dreams} approvals=${scene.home.pendingApprovals}` : ""].filter(Boolean);
  if (context.length) lines.push(context.join(" | "));
  if (scene.notices.length) lines.push(`Notices: ${scene.notices.map(n => `${n.code} ${quote(n.message)}`).join("; ")}`);
  for (const a of scene.actions) {
    const ready = a.type === "ready_check" ? ` | ${a.estimate.estimatedActions} actions / ${a.estimate.estimatedMinutes} min / ${a.estimate.energyCost} energy reserved | ${READY_CHECK_QUESTION}` : "";
    lines.push(`${a.n}. ${a.id} | ${quote(a.label)} | cost=${a.energyCost}${a.funding === "reservation" ? " reserved" : ""}${a.needsText ? ` | text<=${a.maxTextLength}` : ""}${ready}`);
  }
  lines.push('Hint: asw act <n> "text" | asw wait');
  return lines.join("\n");
}
