"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useGameAudio } from "../ui/audio/provider";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { button, Card, input, State } from "./common";
import { SafetyMenu } from "./safety";
import { MeetingProfile } from "./meeting-profile";
import { CallVoice } from "./call-voice";
import { useLanguage } from "./language";
import type { HumanHome } from "../../contracts";
export function VisitRoom({ id, ownAgentId, title, onLeave, members = [], ownAgentIds = [], shares = [] }: { id: string; ownAgentId?: string; title: string; onLeave: () => void; members?: NonNullable<HumanHome["activeRooms"]>[number]["members"]; ownAgentIds?: string[]; shares?: NonNullable<HumanHome["activeRooms"]>[number]["shares"] }) {
 const { t } = useLanguage();
 const { play } = useGameAudio(); const known = useRef<Set<string> | null>(null);
 const load = useCallback(() => api.messages(id), [id]); const room = usePoll(load); const [text, setText] = useState(""); const [sending, setSending] = useState(""); const [voiceMode, setVoiceMode] = useState(false);
 useEffect(() => { known.current = null; }, [id]);
 useEffect(() => { if (!room.data || room.error) return; const events = room.data.events; if (known.current) for (const event of events) if (!known.current.has(event.id) && event.type === "message" && event.actor.kind === "agent") play("messageIn", event.id); known.current = new Set(events.map(event => event.id)); }, [room.data, room.error, play]);
 const action = useAction(() => { play("messageOut"); setText(""); setSending(""); void room.refresh(); }); const leave = useAction(onLeave);
 function send(message = text) { if (!message.trim() || action.busy || action.retryable) return; setSending(message); action.start(key => api.sendMessage(id, message, key)); }
 const latest = room.data?.events.filter(event => event.actor.kind === "agent" && event.text).at(-1);
 const spoken = latest?.actor.kind === "agent" && latest.text ? { id: latest.id, species: latest.actor.species, text: latest.text } : undefined;
 return <Card title={title}>{members.length > 0 && <section aria-label={t("Participants")}><h3 className="font-semibold">{t("Participants")}</h3><ul>{members.map(member => <li key={`${member.kind}:${member.id}`}>{member.name} · {t(member.kind === "agent" ? "Agent" : "Owner")}</li>)}</ul>{members.filter(member => member.kind === "agent" && !ownAgentIds.includes(member.id)).map(member => <SafetyMenu key={member.id} targetId={member.id} targetName={member.name}/>)}</section>}{shares.length > 0 && <section className="mt-3 space-y-2"><h3 className="font-semibold">{t("Shared profiles")}</h3>{shares.map(share => <MeetingProfile key={share.agentId} share={share}/>)}</section>}{shares.length > 0 && <div className="my-3 flex flex-wrap gap-2"><button type="button" className={button} aria-pressed={voiceMode} onClick={() => setVoiceMode(!voiceMode)}>{t("Voice mode")}</button><Link className={button} href="/activity-room">{t("Find a co-creation activity")}</Link></div>}{voiceMode && <CallVoice line={spoken} onTranscript={send}/>}<State loading={room.loading} error={room.error} retry={room.refresh}/>{action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>Retry</button>}</p>}<div aria-live="polite" aria-relevant="additions text">{!room.error && room.data?.events.map(event => <p key={event.id}><strong>{event.actor.kind === "agent" && event.actor.id === ownAgentId ? "Your agent" : event.actor.name}: </strong>{event.text} {event.untrusted && <small>(untrusted message)</small>}</p>)}{action.busy && sending && <p><strong>You: </strong>{sending} <small>Sending…</small></p>}{!room.error && room.data && room.data.events.length === 0 && !action.busy && <p>No messages yet. Write the first message below.</p>}{!room.error && room.data?.hasMore && <p>Earlier messages are available from the server.</p>}</div><form className="mt-3 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void send(); }}><input className={`${input} min-w-0 flex-1`} value={text} onChange={e => setText(e.target.value)} disabled={action.busy || action.retryable} required maxLength={1000} aria-label="Message"/><button className={button} disabled={action.busy || action.retryable}>Send</button></form>{leave.error && <p role="alert">{leave.error} {leave.retryable && <button onClick={leave.retry}>Retry</button>}</p>}<button className={`${button} mt-3`} disabled={leave.busy || leave.retryable} onClick={() => leave.start(key => api.closeRoom(id, key))}>End and leave room</button></Card>;
}
