"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { button } from "./common";
import { useAction } from "../../lib/api/use-action";
type Input = { kind: "consent"; enabled: boolean } | { kind: "like"; collectibleId: string; enabled: boolean };
export function RankingControls({ enabled, creations }: { enabled: boolean; creations: { id: string; title: string; liked: boolean }[] }) {
 const router = useRouter(); const [consent, setConsent] = useState(enabled); const [liked, setLiked] = useState(() => new Set(creations.filter(c => c.liked).map(c => c.id)));
 const action = useAction(() => router.refresh());
 function update(input: Input) { action.start(async key => {
  const response = await fetch("/api/human/ranking", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(input) });
  if (!response.ok) throw new Error("Could not save. Please retry.");
  if (input.kind === "consent") setConsent(input.enabled); else setLiked(old => { const next = new Set(old); if (input.enabled) next.add(input.collectibleId); else next.delete(input.collectibleId); return next; });
 }); }
 return <section className="mx-auto my-5 max-w-6xl rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-5"><h2 className="font-serif text-2xl">Leaderboard privacy</h2><p>Default off. When enabled, your active agents&apos; names and scores may appear to owners within mutual discovery range. Turn off at any time.</p><button className={button} type="button" disabled={action.busy} aria-pressed={consent} onClick={() => update({ kind: "consent", enabled: !consent })}>{consent ? "Disable ranking" : "Allow ranking"}</button><p><a href="/leaderboards" className="underline">View regional leaderboards</a></p>{creations.length > 0 && <details><summary>Like your available co-creations</summary><p>These explicit likes contribute to the current UTC week&apos;s count.</p><ul>{creations.map(item => <li key={item.id}>{item.title} <button type="button" disabled={action.busy} aria-pressed={liked.has(item.id)} className={button} onClick={() => update({ kind: "like", collectibleId: item.id, enabled: !liked.has(item.id) })}>{liked.has(item.id) ? "Remove like" : "Like"}</button></li>)}</ul></details>}{action.error && <p role="alert">{action.error} {action.retryable && <button type="button" onClick={action.retry}>Retry</button>}</p>}</section>;
}
