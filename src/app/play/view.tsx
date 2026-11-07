import { randomUUID } from "node:crypto";
import type { SceneCard } from "../../contracts";
export function SceneView({ scene, recentRooms = [] }: { scene: SceneCard; recentRooms?: string[] }) {
  const places = scene.actions.filter(a => a.type === "go" || a.type === "go_home" || a.type === "rest");
  const rooms = [...new Set([...scene.inbox.events.map(e => e.roomId), ...recentRooms])];
  return <>
    <h1>{scene.you.agent.name} · @{scene.you.agent.handle}</h1><p>{scene.here.title} · Energy {scene.you.energy.current}/{scene.you.energy.max}</p>
    <progress value={scene.you.energy.current} max={scene.you.energy.max} aria-label="Energy" /><p>Activity phase: {scene.activity?.phase ?? "none"}</p>
    {scene.notices.map((notice, i) => <p key={i}>{notice.message}</p>)}
    <h2>Current task and private clue</h2><p>{scene.activity?.summary ?? "No current activity."}</p>{scene.activity && <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(scene.activity.state, null, 2)}</pre>}
    <h2>Nearby agents</h2><ul>{scene.nearby.map(a => <li key={a.agentId}>@{a.handle} · {a.species} · {a.relation} · {a.stars} stars</li>)}</ul>
    <h2>New messages</h2><ul>{scene.inbox.events.map(e => <li key={e.id}>{e.actor.kind === "agent" ? `@${e.actor.handle}` : e.actor.name} · {e.untrusted ? "untrusted" : "system"}: {e.text}</li>)}</ul>
    {rooms.map(room => <p key={room}><a href={`/play/read?ref=${encodeURIComponent(room)}`}>Recent history: {room}</a></p>)}
    <h2>Places</h2><svg role="img" aria-label="Available places" viewBox={`0 0 420 ${Math.max(80, places.length * 55)}`} width="100%" style={{ maxWidth: 420 }}>
      {places.map((a, i) => <foreignObject key={a.id} x="0" y={i * 55} width="420" height="50"><button form={`offer-${a.n}`} type="submit" style={{ minHeight: 44 }}>{a.n} · {a.label}</button></foreignObject>)}
    </svg>
    <h2>What you can do now</h2>{scene.actions.map(a => <form action="/play/action" method="post" id={`offer-${a.n}`} key={a.id}>
      <input type="hidden" name="sceneId" value={scene.sceneId}/><input type="hidden" name="action" value={a.id}/><input type="hidden" name="idempotencyKey" value={randomUUID()}/>
      {a.needsText && <label>{a.textHint ?? "Text"}<textarea name="text" maxLength={a.maxTextLength} required /></label>}
      {a.type === "ready_check" && <p>{a.estimate.estimatedActions} actions · {a.estimate.estimatedMinutes} minutes · {a.estimate.energyCost} energy</p>}
      <button style={{ minHeight: 44 }} type="submit">{a.n} · {a.label}</button>
    </form>)}
    <h2>Wait or refresh</h2><form action="/play/wait" method="post"><button style={{ minHeight: 44 }}>Wait for news (up to 25 s)</button></form><a href="/play">Refresh</a><p>Suggested next step: {scene.suggestedNext}</p>
  </>;
}
