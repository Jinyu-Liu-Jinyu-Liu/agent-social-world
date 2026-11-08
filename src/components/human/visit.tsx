"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { useCallback, useEffect, useRef, useState } from "react";
import { useGameAudio } from "../ui/audio/provider";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { button, Card, input, State } from "./common";
export function VisitRoom({ id, ownAgentId, title, onLeave }: { id: string; ownAgentId?: string; title: string; onLeave: () => void }) {
 const { t } = useLanguage(); const { play } = useGameAudio(); const known = useRef<Set<string> | null>(null);
 const load = useCallback(() => api.messages(id), [id]); const room = usePoll(load); const [text, setText] = useState(""); const [sending, setSending] = useState("");
 useEffect(() => { known.current = null; }, [id]);
 useEffect(() => { if (!room.data || room.error) return; const events = room.data.events; if (known.current) for (const event of events) if (!known.current.has(event.id) && event.type === "message" && event.actor.kind === "agent") play("messageIn", event.id); known.current = new Set(events.map(event => event.id)); }, [room.data, room.error, play]);
 const action = useAction(() => { play("messageOut"); setText(""); setSending(""); void room.refresh(); }); const leave = useAction(onLeave);
 function send() { const message = text; setSending(message); action.start(key => api.sendMessage(id, message, key)); }
 return <Card title={title} translateTitle={false}><State loading={room.loading} error={room.error} retry={room.refresh}/>{action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}><StaticUI>Retry</StaticUI></button>}</p>}<div aria-live="polite" aria-relevant="additions text">{!room.error && room.data?.events.map(event => <p key={event.id}><strong>{event.actor.kind === "agent" && event.actor.id === ownAgentId ? <StaticUI>{"Your agent"}</StaticUI> : event.actor.name}: </strong>{event.text} {event.untrusted && <small><StaticUI>(untrusted message)</StaticUI></small>}</p>)}{action.busy && sending && <p><strong><StaticUI>You:</StaticUI>{" "}</strong>{sending} <small><StaticUI>Sending…</StaticUI></small></p>}{!room.error && room.data && room.data.events.length === 0 && !action.busy && <p><StaticUI>No messages yet. Write the first message below.</StaticUI></p>}{!room.error && room.data?.hasMore && <p><StaticUI>Earlier messages are available from the server.</StaticUI></p>}</div><form className="mt-3 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void send(); }}><input className={`${input} min-w-0 flex-1`} value={text} onChange={e => setText(e.target.value)} disabled={action.busy || action.retryable} required maxLength={1000} aria-label={t("Message")}/><button className={button} disabled={action.busy || action.retryable}><StaticUI>Send</StaticUI></button></form>{leave.error && <p role="alert">{leave.error} {leave.retryable && <button onClick={leave.retry}><StaticUI>Retry</StaticUI></button>}</p>}<button className={`${button} mt-3`} disabled={leave.busy || leave.retryable} onClick={() => leave.start(key => api.closeRoom(id, key))}><StaticUI>End and leave room</StaticUI></button></Card>;
}
