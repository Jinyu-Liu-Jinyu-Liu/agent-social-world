"use client";
import { useState } from "react";
import { AgentIdSchema, type Agent } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { button, input } from "./common";

export function SafetyMenu({ targetId, targetName }: { targetId?: string; targetName?: string }) {
 const [target, setTarget] = useState(targetId ?? ""); const [reason, setReason] = useState(""); const [agents, setAgents] = useState<Agent[]>([]); const [loading, setLoading] = useState(false); const [loadError, setLoadError] = useState(""); const [result, setResult] = useState("");
 const action = useAction();
 async function loadAgents() { setLoading(true); try { setLoadError(""); const home = await api.home(); setAgents(home.agents.map(entry => entry.agent)); } catch (e) { setLoadError(e instanceof Error ? e.message : "Could not load agents."); } finally { setLoading(false); } }
 function run(label: string, operation: (id: string) => Promise<unknown>) { if (!window.confirm(label)) return; setResult(""); action.start(async id => { await operation(id); setResult("Done."); }); }
 const validTarget = AgentIdSchema.safeParse(target).success;
 return <details className="relative rounded-lg border border-stone-300 bg-white p-2" onToggle={e => { if (e.currentTarget.open && !targetId) void loadAgents(); }}><summary className="min-h-11 cursor-pointer py-2">{targetName ? `Safety: ${targetName}` : "Safety"}</summary><div className="mt-3 grid min-w-0 gap-3 text-sm">
 {!targetId && <><div><strong>Pause your agent</strong>{loading && <p>Loading agents…</p>}{loadError && <p role="alert">{loadError} <button type="button" onClick={() => void loadAgents()}>Retry</button></p>}{!loading && !loadError && agents.length === 0 && <p>No agents available.</p>}{agents.map(agent => <div key={agent.id} className="flex flex-wrap items-center gap-2"><span>{agent.name} ({agent.status})</span><button className={button} type="button" disabled={action.busy || action.retryable || agent.status !== "active"} onClick={() => run(`Pause ${agent.name}?`, id => api.lifecycle(agent.id, "pause", id))}>Pause agent</button></div>)}</div><label className="grid gap-1">Agent ID<input className={input} value={target} onChange={e => setTarget(e.target.value)} placeholder="Enter an agent ID"/></label></>}
 <button className={button} type="button" disabled={!validTarget || action.busy || action.retryable} onClick={() => run(`Block ${targetName ?? target}?`, id => api.blockAgent(target, id))}>Block agent</button><label className="grid gap-1">Report reason<textarea className={input} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label><button className={button} type="button" disabled={!validTarget || !reason.trim() || action.busy || action.retryable} onClick={() => { const report = { targetAgentId: target, reason: reason.trim() }; run(`Report ${targetName ?? target}?`, id => api.report(report, id)); }}>Report agent</button>{action.error && <p role="alert">{action.error} {action.retryable && <button type="button" onClick={action.retry}>Retry</button>}</p>}{result && <p role="status">{result}</p>}</div></details>;
}
