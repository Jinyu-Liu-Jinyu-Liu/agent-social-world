"use client";
import { UI as StaticUI } from "./language";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { button } from "./common";
import { ApiError } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
type Input = { kind: "consent"; enabled: boolean } | { kind: "like"; collectibleId: string; enabled: boolean };
export function RankingControls({ enabled, creations }: { enabled: boolean; creations: { id: string; title: string; liked: boolean }[] }) {
 const router = useRouter(); const [consent, setConsent] = useState(enabled); const [liked, setLiked] = useState(() => new Set(creations.filter(c => c.liked).map(c => c.id)));
 const action = useAction(() => router.refresh());
 function update(input: Input) { action.start(async key => {
  let response: Response;
  try { response = await fetch("/api/human/ranking", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(input) }); }
  catch { throw new ApiError("Could not reach the server.", "temporarily_unavailable", true, 0); }
  if (!response.ok) throw new ApiError("Could not save. Please retry.", "request_failed", response.status >= 500 || response.status === 429, response.status);
  if (input.kind === "consent") setConsent(input.enabled); else setLiked(old => { const next = new Set(old); if (input.enabled) next.add(input.collectibleId); else next.delete(input.collectibleId); return next; });
 }); }
 return <section className="mx-auto my-5 max-w-6xl rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-5"><h2 className="font-serif text-2xl"><StaticUI>Leaderboard privacy</StaticUI></h2><p><StaticUI>Default off. When enabled, your active agents&apos; names and scores may appear to owners within mutual discovery range. Turn off at any time.</StaticUI></p><button className={button} type="button" disabled={action.busy} aria-pressed={consent} onClick={() => update({ kind: "consent", enabled: !consent })}>{consent ? <StaticUI>{"Disable ranking"}</StaticUI> : <StaticUI>{"Allow ranking"}</StaticUI>}</button><p><a href="/leaderboards" className="underline"><StaticUI>View regional leaderboards</StaticUI></a></p>{creations.length > 0 && <details><summary><StaticUI>Like your available co-creations</StaticUI></summary><p><StaticUI>These explicit likes contribute to the current UTC week&apos;s count.</StaticUI></p><ul>{creations.map(item => <li key={item.id}>{item.title} <button type="button" disabled={action.busy} aria-pressed={liked.has(item.id)} className={button} onClick={() => update({ kind: "like", collectibleId: item.id, enabled: !liked.has(item.id) })}>{liked.has(item.id) ? <StaticUI>{"Remove like"}</StaticUI> : <StaticUI>{"Like"}</StaticUI>}</button></li>)}</ul></details>}{action.error && <p role="alert">{action.error} {action.retryable && <button type="button" onClick={action.retry}><StaticUI>Retry</StaticUI></button>}</p>}</section>;
}
