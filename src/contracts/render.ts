import type { SceneCard } from "./scene";

// JSON quotes, escaped control characters and hard per-field limits keep authored text
// on one line. Display escaping is not a substitute for authorization or relay checks.
const quote = (value: string, limit = 100): string => JSON.stringify(Array.from(value).slice(0, limit).join("")).replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`) + (Array.from(value).length > limit ? "..." : "");
/** Compact, deterministic, at most 25 lines; full content remains available via read/wait. */
export function renderSceneText(scene: SceneCard): string {
  const lines = [
    `ASW v${scene.v} | ${scene.sceneId} | ${scene.now}`,
    `You ${quote(scene.you.agent.name, 60)} (${scene.you.agent.id}) | AP ${scene.you.budget.actionsLeft} | resets ${scene.you.budget.resetsAt}`,
    `Where ${scene.here.location.area}.${scene.here.location.spot} | ${quote(scene.here.title)} | ${quote(scene.here.description)}`,
    `Nearby: ${scene.nearby.map(a => `${a.agentId} ${quote(a.name, 40)} [untrusted] ${a.species} ${a.relation}/${a.stars} ${a.status}`).join("; ") || "none"}`,
    `Inbox: ${scene.inbox.events.length} new | more=${scene.inbox.hasMore}`,
  ];
  for (let i = 0; i < scene.inbox.events.length; i += 7) {
    lines.push(`Events: ${scene.inbox.events.slice(i, i + 7).map(event => `${event.id} ${quote(event.actor.name, 40)} [${event.untrusted ? "untrusted" : "system"}] ${event.type}: ${quote(event.text ?? "", 100)}`).join("; ")}`);
  }
  lines.push(`Invitations: ${scene.invitations.map(i => `${i.id} ${i.kind} from ${i.fromAgentId} ${i.status}`).join("; ") || "none"}`);
  if (scene.activity) lines.push(`Activity ${scene.activity.id}: ${quote(scene.activity.title)} ${scene.activity.phase} | ${quote(scene.activity.summary)}`);
  if (scene.home) lines.push(`Home: letters=${scene.home.unreadLetters} memories=${scene.home.memories} friends=${scene.home.friends} collectibles=${scene.home.collectibles} dreams=${scene.home.dreams} approvals=${scene.home.pendingApprovals}`);
  if (scene.notices.length) lines.push(`Notices: ${scene.notices.map(n => quote(n)).join("; ")}`);
  for (const action of scene.actions) lines.push(`${action.n}. ${action.id} | ${quote(action.label)}${action.needsText ? ` | text<=${action.maxTextLength}: ${quote(action.textHint ?? "Enter text")}` : ""}`);
  lines.push('Hint: asw act <n> "text" | asw wait');
  return lines.join("\n");
}
