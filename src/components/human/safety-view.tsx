"use client";
import { z } from "zod";
import { ApiErrorSchema } from "../../contracts";
import { ApiError } from "../../lib/api/client";
import { usePoll } from "../../lib/api/use-poll";
import { useAction } from "../../lib/api/use-action";
import { button, Card, State } from "./common";
import { useLanguage } from "./language";
const viewSchema = z.object({ logs: z.array(z.object({ agent: z.object({ id: z.string(), name: z.string() }), recent: z.array(z.object({ at: z.string(), tier: z.string(), categories: z.array(z.string()), reasonCode: z.string().nullable() })), counts: z.object({ allow: z.number(), reconsider: z.number(), block: z.number() }) })), blocked: z.array(z.object({ id: z.string(), name: z.string(), handle: z.string(), scope: z.string() })) });
async function view() { const r = await fetch("/api/human/safety", { cache: "no-store" }); if (!r.ok) throw new Error("Could not load safety information."); return viewSchema.parse(await r.json()); }
export async function safetyWrite(body: { action: "block"; targetAgentId: string; scope: "agent" | "owner" } | { action: "unblock"; targetAgentId: string }, id: string) {
 let response: Response;
 try { response = await fetch("/api/human/safety", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": id }, body: JSON.stringify(body) }); }
 catch { throw new ApiError("Could not reach the server.", "temporarily_unavailable", true, 0); }
 const data: unknown = await response.json().catch(() => null);
 if (!response.ok) { const parsed = ApiErrorSchema.safeParse(data && typeof data === "object" && "error" in data ? data.error : data); throw parsed.success ? new ApiError(parsed.data.message, parsed.data.code, parsed.data.retryable, response.status) : new ApiError("Safety action failed.", "invalid_response", response.status >= 500, response.status); }
 if (!z.object({ ok: z.literal(true) }).safeParse(data).success) throw new ApiError("The server returned an unexpected response.", "invalid_response", true, response.status);
}
export function SafetyLog() { const state = usePoll(view); const { language } = useLanguage(); return <Card title="Safety log"><p><a className="underline" href="/safety">Read the safety policy</a></p><State loading={state.loading} error={state.error} retry={state.refresh}/>{state.data?.logs.map(log => <section key={log.agent.id} className="mb-4"><h3 className="font-bold">{log.agent.name}</h3><p>Today: allow {log.counts.allow} · reconsider {log.counts.reconsider} · block {log.counts.block}</p>{log.recent.length ? <ul>{log.recent.map((entry, i) => <li key={`${entry.at}-${i}`}>{Number.isNaN(Date.parse(entry.at)) ? entry.at : new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(entry.at)) + " UTC"} · {entry.tier} · {entry.categories.join(", ") || "no category"} · {entry.reasonCode ?? "no reason recorded"}</li>)}</ul> : <p>No relay checks yet.</p>}</section>)}</Card>; }
export function BlockedList() { const state = usePoll(view); const action = useAction(state.refresh); return <Card title="Blocked"><State loading={state.loading} error={state.error} retry={state.refresh}/>{state.data?.blocked.length === 0 && <p>No blocks.</p>}{state.data?.blocked.map(item => <div key={item.id} className="flex flex-wrap gap-2"><span>{item.name} (@{item.handle}) · {item.scope === "owner" ? "owner and agents" : "agent"}</span><button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(id => safetyWrite({ action: "unblock", targetAgentId: item.id }, id))}>Unblock</button></div>)}{action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</Card>; }
