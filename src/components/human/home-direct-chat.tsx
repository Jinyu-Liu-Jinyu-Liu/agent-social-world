"use client";
import { useCallback, useState } from "react";
import type { Agent } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { Avatar } from "./avatars";
import { useLanguage } from "./language";
import { button } from "./common";

function Conversation({ agent }: { agent: Agent }) {
 const { t } = useLanguage();
 const fetchMessages = useCallback(() => api.homeMessages(agent.id), [agent.id]);
 const messages = usePoll(fetchMessages, 2000);
 const action = useAction(messages.refresh); const [text, setText] = useState("");
 return <section aria-label={`${agent.name} messages`} className="space-y-3"><div role="log" aria-live="polite" className="uk-inset max-h-80 space-y-2 overflow-auto p-2">{messages.data?.events.map(event => <div key={event.id} className={`flex gap-2 ${event.actor.kind === "human" ? "justify-end" : "justify-start"}`}>{event.actor.kind === "agent" && <Avatar species={agent.species} id={agent.id} className="h-9 w-9 rounded-full"/>}<p className={`max-w-[80%] whitespace-pre-wrap break-words px-1 ${event.actor.kind === "human" ? "uk-bubble-human" : "uk-bubble-agent"}`}><span className="block text-xs font-bold">{event.actor.name}</span>{event.text}</p></div>)}{messages.data?.events.length === 0 && <p>{t("No messages yet.")}</p>}</div>{messages.error && <p role="alert">{messages.error}</p>}<form onSubmit={event => { event.preventDefault(); const value = text; action.start(async id => { await api.sendHomeMessage(agent.id, value, id); setText(""); }); }}><label className="block">{t("Write a message")}<textarea value={text} onChange={e => setText(e.target.value)} maxLength={280} className="block w-full rounded-xl border p-2"/></label><button className={button} disabled={!text.trim() || action.busy || action.retryable}>{t("Send")}</button></form>{action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</section>;
}
export function HomeDirectChat({ agents }: { agents: Agent[] }) {
 const { t } = useLanguage(); const [selected, setSelected] = useState(""); const agent = agents.find(item => item.id === selected) ?? agents[0];
 return <div className="space-y-3"><h2>{t("Message")}</h2>{agents.length > 1 && <label>{t("Agent")}<select value={agent?.id ?? ""} onChange={event => setSelected(event.target.value)}>{agents.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}{agent ? <Conversation key={agent.id} agent={agent}/> : <p>{t("No active agent connected.")}</p>}</div>;
}
