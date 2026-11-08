"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import type { HumanHome } from "../../contracts";
import { useLanguage } from "./language";
import { PushControls } from "./push-controls";

const PhoneAgentSchema = z.object({ id: z.string(), name: z.string(), language: z.enum(["en", "zh"]), style: z.enum(["friendly", "brief"]), quietStart: z.string().nullable().default(null), quietEnd: z.string().nullable().default(null), messages: z.number().int().nonnegative(), invitations: z.array(z.object({ id: z.string(), kind: z.string(), status: z.string(), at: z.string(), expiresAt: z.string(), missed: z.boolean() })) });
const PhoneScreenSchema = z.object({ agents: z.array(PhoneAgentSchema), calls: z.array(z.object({ id: z.string(), kind: z.string(), at: z.string(), status: z.enum(["active", "ended"]) })).default([]) });
type PhoneAgent = z.infer<typeof PhoneAgentSchema>;
export function PhonePanel({ home }: { home?: HumanHome }) {
 const { language } = useLanguage();
 const [agents, setAgents] = useState<PhoneAgent[]>([]); const [calls, setCalls] = useState<z.infer<typeof PhoneScreenSchema>["calls"]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
 async function refresh() {
  try { const response = await fetch("/api/human/phone", { cache: "no-store" }); if (!response.ok) throw Error(); const data = PhoneScreenSchema.parse(await response.json()); setAgents(data.agents); setCalls(data.calls); setError(""); }
  catch { setError(language === "zh" ? "手机记录暂不可用。" : "Phone details are unavailable."); }
 }
 useEffect(() => { const timer = setTimeout(() => { void refresh(); }, 0); return () => clearTimeout(timer); }, []); // eslint-disable-line react-hooks/exhaustive-deps
 async function save(agent: PhoneAgent) {
  setBusy(true);
  try { const response = await fetch("/api/human/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agentId: agent.id, language: agent.language, style: agent.style, idempotencyKey: crypto.randomUUID() }) }); if (!response.ok) throw Error(); await refresh(); }
  catch { setError(language === "zh" ? "保存失败，请重试。" : "Could not save. Try again."); }
  finally { setBusy(false); }
 }
 async function saveQuiet(agent: PhoneAgent, clear = false) {
  setBusy(true);
  try {
   const value = clear ? null : { start: agent.quietStart, end: agent.quietEnd };
   const response = await fetch(`/api/human/agents/${encodeURIComponent(agent.id)}/quiet-hours`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(value) });
   if (!response.ok) throw Error();
   await refresh();
  } catch { setError(language === "zh" ? "免打扰保存失败，请重试。" : "Could not save quiet hours. Try again."); }
  finally { setBusy(false); }
 }
 return <section aria-label="Phone"><h2>{language === "zh" ? "手机" : "Phone"}</h2><p>{language === "zh" ? "这里只显示数量和状态，不显示聊天内容。" : "Only counts and status are shown here, not message bodies."}</p>{error && <p role="alert">{error}</p>}<PushControls/><h3>{language === "zh" ? "通话" : "Calls"}</h3>{calls.length ? calls.map(call => <p key={call.id}>{call.kind === "home_visit" ? "Home visit" : "Meeting"} · {call.status} · {new Date(call.at).toLocaleString()}</p>) : <p>{language === "zh" ? "暂无通话" : "No active calls"}</p>}{agents.map(agent => <article key={agent.id} className="my-3 rounded-xl border border-[#d4c4a3] bg-white p-3"><h3>{agent.name}</h3><p>{language === "zh" ? `消息 ${agent.messages}` : `Messages: ${agent.messages}`}</p><p>{language === "zh" ? `未接邀请 ${agent.invitations.filter(item => item.missed).length}` : `Missed invitations: ${agent.invitations.filter(item => item.missed).length}`}</p><ul>{agent.invitations.map(item => <li key={item.id}>{item.kind} · {item.status} · {new Date(item.at).toLocaleString()} {item.missed ? "· missed" : ""}</li>)}</ul><label>{language === "zh" ? "自动回复语言" : "Auto-reply language"} <select value={agent.language} onChange={e => setAgents(rows => rows.map(row => row.id === agent.id ? { ...row, language: e.target.value as PhoneAgent["language"] } : row))}><option value="en">English</option><option value="zh">中文</option></select></label><label> {language === "zh" ? "语气" : "Tone"} <select value={agent.style} onChange={e => setAgents(rows => rows.map(row => row.id === agent.id ? { ...row, style: e.target.value as PhoneAgent["style"] } : row))}><option value="friendly">Friendly</option><option value="brief">Brief</option></select></label><button type="button" disabled={busy} onClick={() => void save(agent)} className="ml-2 rounded border px-3 py-1">{language === "zh" ? "保存" : "Save"}</button><div className="mt-3"><p>{language === "zh" ? "免打扰时段" : "Quiet hours"} · {home?.human.timezone ?? "local time"}</p><label>{language === "zh" ? "开始" : "Start"} <input type="time" value={agent.quietStart ?? ""} onChange={e => setAgents(rows => rows.map(row => row.id === agent.id ? { ...row, quietStart: e.target.value } : row))}/></label><label> {language === "zh" ? "结束" : "End"} <input type="time" value={agent.quietEnd ?? ""} onChange={e => setAgents(rows => rows.map(row => row.id === agent.id ? { ...row, quietEnd: e.target.value } : row))}/></label><button type="button" disabled={busy || !agent.quietStart || !agent.quietEnd} onClick={() => void saveQuiet(agent)} className="ml-2 rounded border px-3 py-1">{language === "zh" ? "设置" : "Set"}</button><button type="button" disabled={busy} onClick={() => void saveQuiet(agent, true)} className="ml-2 rounded border px-3 py-1">{language === "zh" ? "清除" : "Clear"}</button></div></article>)}</section>;
}
