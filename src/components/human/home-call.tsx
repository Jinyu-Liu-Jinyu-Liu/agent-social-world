"use client";
import { useCallback, useState } from "react";
import { SpeciesSchema, type HumanHome } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { Avatar } from "./avatars";
import { CallVoice } from "./call-voice";
import { button } from "./common";
import { useLanguage } from "./language";
import { isActive } from "./pets";

function LiveCall({ id, onEnd }: { id: string; onEnd: () => void }) {
 const { t, language } = useLanguage(); const [text, setText] = useState("");
 const get = useCallback(() => api.homeCall(id), [id]); const call = usePoll(get, 2000);
 const action = useAction(call.refresh);
 const send = (value: string) => { if (!value.trim()) return; action.start(async key => { await api.sendHomeCallMessage(id, value, key); setText(""); }); };
 const latest = call.data?.events.filter(event => event.actor.kind === "agent").at(-1);
 const line = latest?.actor.kind === "agent" && latest.text ? { id: latest.id, species: latest.actor.species, text: latest.text } : undefined;
 return <div className="uk-phone space-y-3"><h2>{t("Call")}: {t(call.data?.status === "connected" ? "Connected" : call.data?.status === "ended" ? "Ended" : "Ringing")}</h2><div className="flex flex-wrap gap-3">{call.data?.participants.map(person => { const species = SpeciesSchema.safeParse(person.species); return <div key={person.id} className="uk-note p-1 text-center">{species.success && <Avatar species={species.data} id={person.id} className="mx-auto h-14 w-14 rounded-full"/>}<p>{person.name} · {t(person.connected ? "Connected" : "Ringing")}</p><p className="text-xs">≈{person.estimatedPercentPerMinute.toFixed(2)}%/{language === "zh" ? "分钟（预计）" : "min (estimate)"}</p>{call.data?.typing.includes(person.id) && <p>{language === "zh" ? "正在输入…" : "Typing…"}</p>}</div>; })}</div><p className="text-xs">{language === "zh" ? "速率按每小时 5 次消息估算；实际按发送消息计费。" : "Rate estimates five messages per hour; actual energy is charged per message."}</p><div role="log" aria-live="polite" className="uk-inset max-h-60 space-y-2 overflow-auto p-2">{call.data?.events.map(event => <p key={event.id} className={`whitespace-pre-wrap break-words px-1 ${event.actor.kind === "human" ? "uk-bubble-human" : "uk-bubble-agent"}`}><strong>{event.actor.name}: </strong>{event.text}</p>)}</div><CallVoice line={line} onTranscript={send}/><form onSubmit={event => { event.preventDefault(); send(text); }}><label>{t("Write a message")}<textarea className="block w-full rounded-xl border p-2" maxLength={280} value={text} onChange={event => setText(event.target.value)}/></label><button className={button} disabled={!text.trim() || call.data?.status !== "connected" || action.busy || action.retryable}>{t("Send")}</button></form><button className={button} onClick={() => action.start(async key => { await api.endHomeCall(id, key); onEnd(); })}>{t("Hang up")}</button>{call.error && <p role="alert">{call.error}</p>}{action.error && <p role="alert">{action.error}{action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</div>;
}
export function HomeCall({ home }: { home: HumanHome }) {
 const { t, language } = useLanguage(); const [selected, setSelected] = useState(""); const [group, setGroup] = useState(false); const [callId, setCallId] = useState("");
 const groups = usePoll(api.homeGroups, 4000); const action = useAction(); const agents = home.agents.filter(entry => isActive(home, entry.agent.id)).map(entry => entry.agent); const agent = agents.find(item => item.id === selected) ?? agents[0]; const groupRoom = groups.data?.groups.find(item => item.hostAgentId === agent?.id);
 if (callId) return <LiveCall id={callId} onEnd={() => setCallId("")}/>;
 return <div className="uk-phone space-y-3"><h2>{t("Call")}</h2>{agent ? <><label>{t("Agent")}<select className="block rounded-xl border p-2" value={agent.id} onChange={event => setSelected(event.target.value)}>{agents.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{groupRoom && <label><input type="checkbox" checked={group} onChange={event => setGroup(event.target.checked)}/> {language === "zh" ? "呼叫整个家庭群聊" : "Call the home group"}</label>}<button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(async key => { const result = await api.startHomeCall(agent.id, group && groupRoom ? groupRoom.id : undefined, key); setCallId(result.roomId); })}>{t("Call")}</button></> : <p>{t("No active agent connected.")}</p>}{action.error && <p role="alert">{action.error}{action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</div>;
}
