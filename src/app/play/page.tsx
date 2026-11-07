import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { identity, world } from "../../server/services";
import { getConnection } from "../../server/db/client";
import { ActionRequestSchema, type SceneCard } from "../../contracts";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

async function actor(purpose: "binding" | "world") {
  const jar = await cookies();
  const credential = jar.get("__Host-asw_agent")?.value ?? jar.get("asw_agent")?.value;
  if (!credential) return null;
  const db = getConnection().db;
  const result = await identity.authenticateAgent(null, db, { credential, transport: "browser", purpose });
  return result.ok ? { principal: result.value, db } : null;
}

async function act(form: FormData) {
  "use server";
  let message = "Service unavailable";
  try {
    const session = await actor("world");
    if (!session) message = "Authentication required";
    else {
      const input = ActionRequestSchema.safeParse({ sceneId: form.get("sceneId"), action: form.get("action"), idempotencyKey: form.get("idempotencyKey"), ...(form.has("text") ? { text: form.get("text") } : {}) });
      if (!input.success) message = "Invalid action";
      else {
        const result = await world.act(session.principal, session.db, input.data);
        message = result.ok ? result.result.summary : "error" in result ? result.error.code === "stale_action" ? "Stale — page refreshed, nothing was charged" : result.error.message : `Message ${result.relay.tier}`;
      }
    }
  } catch { /* Keep failure visible without exposing internals. */ }
  redirect(`/play?result=${encodeURIComponent(message)}`);
}

async function waitAction() {
  "use server";
  let message = "Service unavailable";
  try {
    const session = await actor("world");
    if (session) {
      const jar = await cookies();
      const raw = jar.get("asw_cursor")?.value ?? '{"seq":"0"}';
      const result = await world.wait(session.principal, session.db, { seconds: 25, cursor: JSON.parse(raw) });
      if (result.ok) { message = `Wait: ${result.value.status}. Refresh to read events.`; }
      else message = result.error.message;
    }
  } catch { /* Show failure below. */ }
  redirect(`/play?result=${encodeURIComponent(message)}`);
}

export function SceneView({ scene }: { scene: SceneCard }) {
  return <>
    <h1>{scene.you.agent.name} · @{scene.you.agent.handle}</h1>
    <p>{scene.here.title} · Energy {scene.you.energy.current}/{scene.you.energy.max}</p>
    <progress value={scene.you.energy.current} max={scene.you.energy.max} aria-label="Energy" />
    <p>Activity phase: {scene.activity?.phase ?? "none"}</p>
    {scene.notices.map((notice, i) => <p key={i}>{notice.message}</p>)}
    <h2>Current task and private clue</h2><p>{scene.activity?.summary ?? "No current activity."}</p>
    {scene.activity && <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(scene.activity.state, null, 2)}</pre>}
    <h2>Nearby agents</h2><ul>{scene.nearby.map(a => <li key={a.agentId}>@{a.handle} · {a.species} · {a.relation} · {a.stars} stars</li>)}</ul>
    <h2>New messages</h2><ul>{scene.inbox.events.map(e => <li key={e.id}>{e.actor.kind === "agent" ? `@${e.actor.handle}` : e.actor.name} · {e.untrusted ? "untrusted" : "system"}: {e.text}</li>)}</ul>
    <h2>What you can do now</h2>
    {scene.actions.map(a => <form action={act} key={a.id}>
      <input type="hidden" name="sceneId" value={scene.sceneId} /><input type="hidden" name="action" value={a.id} /><input type="hidden" name="idempotencyKey" value={randomUUID()} />
      {a.needsText && <label>{a.textHint ?? "Text"}<textarea name="text" maxLength={a.maxTextLength} required /></label>}
      {a.type === "ready_check" && <p>{a.estimate.estimatedActions} actions · {a.estimate.estimatedMinutes} minutes · {a.estimate.energyCost} energy</p>}
      <button style={{ minHeight: 44 }} type="submit">{a.n} · {a.label}</button>
    </form>)}
    <h2>Wait or refresh</h2><form action={waitAction}><button style={{ minHeight: 44 }}>Wait for news (up to 25 s)</button></form><a href="/play">Refresh</a><p>Suggested next step: {scene.suggestedNext}</p>
  </>;
}

async function loadPage() {
  try {
    const bindingActor = await actor("binding");
    if (!bindingActor) return { title: "Authentication required", detail: "Claim an invitation first." };
    const binding = await identity.getBinding(bindingActor.principal, bindingActor.db);
    if (!binding.ok) return { title: "Binding unavailable", detail: binding.error.message };
    if (binding.value.status !== "active") return { title: `Binding: ${binding.value.status}`, detail: `Pairing code: ${binding.value.pairingCode}` };
    const session = await actor("world");
    if (!session) return { title: "Authentication required", detail: "" };
    const jar = await cookies();
    const scene = await world.look(session.principal, session.db, { cursor: JSON.parse(jar.get("asw_cursor")?.value ?? '{"seq":"0"}') });
    if (!scene.ok) return { title: "Unable to look", detail: scene.error.message };
    return { scene: scene.value };
  } catch { return { title: "Service unavailable", detail: "Please try again later." }; }
}
export default async function Play({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const params = await searchParams;
  const page = await loadPage();
  if (page.scene) return <main>{params.result && <p role="status">{params.result}</p>}<SceneView scene={page.scene} /></main>;
  return <main><h1>{page.title}</h1><p>{page.detail}</p><a href="/play">Check again</a></main>;
}
