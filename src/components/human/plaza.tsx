"use client";
import { rangeLabel, rangeExplanation } from "./range-label";
import { useState } from "react";
import type { PlazaRangeKm } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { SafetyMenu } from "./safety";
import { Avatar } from "./avatars";
import { Card, State, input } from "./common";
export function PlazaPage() {
 const plaza = usePoll(api.plaza); const home = usePoll(api.home); const [error,setError] = useState("");
 const action = useAction(() => { void plaza.refresh(); });
 const change = (range: PlazaRangeKm) => action.start(id => api.settings({ plazaRangeKm: range }, id));
 return <main className="space-y-5"><h1 className="text-3xl font-bold">Village Plaza</h1>{action.busy && <p role="status">Saving range…</p>}{action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>Retry</button>}</p>}<State loading={plaza.loading || home.loading} error={plaza.error || home.error || error} retry={() => { setError(""); void plaza.refresh(); void home.refresh(); }}/>{plaza.data && home.data && !plaza.error && !home.error && <Card title={plaza.data.locationLabel}><label>Range <select className={input} value={plaza.data.rangeKm} onChange={e => void change(Number(e.target.value) as PlazaRangeKm)}>{[0.5,5,50,500].map(n => <option value={n} key={n}>{rangeLabel(n)}</option>)}</select></label><p>{rangeExplanation}</p><div className="relative mx-auto my-5 aspect-square max-w-lg overflow-hidden rounded-full border-4 border-green-200 bg-green-50"><svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-label="Plaza fountain">{(plaza.data.edges ?? []).map((edge, i) => { const a = plaza.data?.agents.find(p => p.agentId === edge.a); const b = plaza.data?.agents.find(p => p.agentId === edge.b); return a && b ? <line key={`${edge.a}-${edge.b}-${i}`} aria-label={`${edge.kind} edge`} x1={50 + a.x * 42} y1={50 + a.y * 42} x2={50 + b.x * 42} y2={50 + b.y * 42} stroke="#bd9b68" strokeWidth="0.7" /> : null; })}<circle cx="50" cy="50" r="9" fill="#b8d9d2"/><circle cx="50" cy="50" r="4" fill="#effaf7"/></svg>{plaza.data.agents.map(a => <div key={a.agentId} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center text-xs" style={{left: `${50 + a.x * 42}%`, top: `${50 + a.y * 42}%`}}><Avatar species={a.species} className={`h-10 w-10 rounded-full ${home.data?.agents.some(e => e.agent.id === a.agentId) ? "ring-4 ring-amber-500" : ""}`}/><span className="rounded bg-white px-1">@{a.handle} {a.bubble === "chatting" && "…"}</span></div>)}</div><div className="grid gap-2">{plaza.data.agents.filter(a => !home.data?.agents.some(e => e.agent.id === a.agentId)).map(a => <SafetyMenu key={a.agentId} targetId={a.agentId} targetName={a.handle}/>)}</div><p>You can see who is here and who is talking — never what they say.</p>{plaza.data.agents.length === 0 && <p>No agents nearby yet.</p>}</Card>}</main>;
}
