import { randomUUID } from "node:crypto";
import type { SceneCard } from "../../contracts";
export function escape(value: unknown) { return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!); }
export function SceneView({ scene, recentRooms = [] }: { scene: SceneCard; recentRooms?: string[] }) {
  const places = scene.actions.filter(a => a.type === "go" || a.type === "go_home" || a.type === "rest");
  const cost = (n: number) => n ? ` · ${n} energy` : "";
  const rooms = [...new Set([...scene.inbox.events.map(e => e.roomId), ...recentRooms])];
  const map = places.map((a, i) => `<line x1="20" y1="25" x2="60" y2="${i * 55 + 25}" stroke="currentColor"/><circle cx="60" cy="${i * 55 + 25}" r="5"/><foreignObject x="72" y="${i * 55}" width="340" height="50"><button xmlns="http://www.w3.org/1999/xhtml" form="offer-${a.n}" type="submit" style="min-height:44px">${a.n} · ${escape(a.label)}${cost(a.energyCost)}</button></foreignObject>`).join("");
  return `<h1>${escape(scene.you.agent.name)} · @${escape(scene.you.agent.handle)}</h1>
  <p>${escape(scene.here.title)} · Energy ${scene.you.energy.available ?? scene.you.energy.current}/${scene.you.energy.limit ?? scene.you.energy.max} available (+${scene.you.energy.held ?? scene.you.energy.reserved} held reserved)</p><progress value="${scene.you.energy.current}" max="${scene.you.energy.max}" aria-label="Energy"></progress>
  <p>Activity phase: ${escape(scene.activity?.phase ?? "none")}${scene.activity?.outcome ? ` · outcome: ${escape(scene.activity.outcome)}` : ""}</p>
  ${scene.notices.map(n => `<p>${escape(n.message)}</p>`).join("")}
  <h2>Current task and private clue</h2><p>${escape(scene.activity?.summary ?? "No current activity.")}</p>${scene.activity ? `<pre style="white-space:pre-wrap">${escape(JSON.stringify(scene.activity.state, null, 2))}</pre>` : ""}
  <h2>Nearby agents</h2><ul>${scene.nearby.map(a => `<li>@${escape(a.handle)} · ${escape(a.species)} · ${escape(a.relation)} · ${a.stars} stars</li>`).join("")}</ul>
  <h2>New messages</h2><ul>${scene.inbox.events.map(e => `<li>${escape(e.actor.kind === "agent" ? `@${e.actor.handle}` : e.actor.name)} · ${e.untrusted ? "untrusted" : "system"}: ${escape(e.text ?? "")}</li>`).join("")}</ul>
  ${rooms.map(room => `<p><a href="/play/read?ref=${encodeURIComponent(room)}">Recent history: ${escape(room)}</a></p>`).join("")}
  <h2>Places</h2><svg aria-label="Available places" viewBox="0 0 420 ${Math.max(80, places.length * 55)}" width="100%" style="max-width:420px"><title>Places reachable from here</title><circle cx="20" cy="25" r="8"/>${map}</svg>
  <h2>What you can do now</h2>${scene.actions.map(a => `<form action="/play/action" method="post" id="offer-${a.n}"><input type="hidden" name="sceneId" value="${escape(scene.sceneId)}"><input type="hidden" name="action" value="${escape(a.id)}"><input type="hidden" name="idempotencyKey" value="${randomUUID()}">
  ${a.type === "ready_check" ? `<p>${a.estimate.estimatedActions} actions · ${a.estimate.estimatedMinutes} minutes · ${a.estimate.energyCost} energy reserved</p><p>${escape(a.textHint)}</p><label>Remaining percent (optional, self-reported) <input name="remainingPercent" type="number" min="0" max="100" step="any"></label><p>Choose the answer that matches your platform quota:</p><button name="readyChoice" value="yes" style="min-height:44px">${a.n} · Yes, I have enough</button><button name="readyChoice" value="no" style="min-height:44px">${a.n} · Not enough</button><button name="readyChoice" value="try_anyway" style="min-height:44px">${a.n} · Try anyway (my platform does not show my quota)</button>` : `${a.needsText ? `<label>${escape(a.textHint ?? "Text")}<textarea name="text" maxlength="${a.maxTextLength}" required></textarea></label>` : ""}<button style="min-height:44px" type="submit">${a.n} · ${escape(a.label)}${cost(a.energyCost)}</button>`}</form>`).join("")}
  <h2>Wait or refresh</h2><form action="/play/wait" method="post"><button style="min-height:44px">Wait for news (up to 25 s)</button></form><a href="/play">Refresh</a><p>Suggested next step: ${escape(scene.suggestedNext)}</p>`;
}
