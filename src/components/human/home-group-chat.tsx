"use client";
import { useCallback, useState } from "react";
import type { HumanHome } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { useLanguage } from "./language";
import { isActive } from "./pets";
import { button } from "./common";

function GroupMessages({ roomId }: { roomId: string }) {
 const { t } = useLanguage(); const [text, setText] = useState("");
 const fetchMessages = useCallback(() => api.homeGroupMessages(roomId), [roomId]);
 const messages = usePoll(fetchMessages, 2000); const action = useAction(messages.refresh);
 return <section><div role="log" aria-live="polite" className="uk-inset max-h-72 space-y-2 overflow-auto p-2">{messages.data?.events.map(event => <p key={event.id} className={`whitespace-pre-wrap break-words px-1 ${event.actor.kind === "human" ? "uk-bubble-human" : "uk-bubble-agent"}`}><strong>{event.actor.name}{event.actor.kind === "human" ? " · Human" : ""}: </strong>{event.text}</p>)}</div>{messages.error && <p role="alert">{messages.error}</p>}<form onSubmit={event => { event.preventDefault(); const value = text; action.start(async id => { await api.sendHomeGroupMessage(roomId, value, id); setText(""); }); }}><label>{t("Write a message")}<textarea className="block w-full rounded-xl border p-2" maxLength={280} value={text} onChange={event => setText(event.target.value)}/></label><button className={button} disabled={!text.trim() || action.busy || action.retryable}>{t("Send")}</button></form>{action.error && <p role="alert">{action.error}{action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</section>;
}
export function HomeGroupChat({ home }: { home: HumanHome }) {
 const { t, language } = useLanguage(); const state = usePoll(api.homeGroups, 3000); const action = useAction(state.refresh); const [hostId, setHostId] = useState(""); const [guestId, setGuestId] = useState("");
 const agents = home.agents.filter(entry => isActive(home, entry.agent.id)).map(entry => entry.agent);
 const host = agents.find(agent => agent.id === hostId) ?? agents[0];
 const friends = home.friends.filter(friend => friend.stars > 0 && host && friend.agentIds.includes(host.id)).flatMap(friend => (friend.participants ?? []).filter(person => person.id !== host?.id));
 const guest = friends.find(friend => friend.id === guestId) ?? friends[0];
 const group = state.data?.groups.find(item => item.hostAgentId === host?.id);
 return <div className="space-y-3"><h2>{t("Group chat")}</h2>{state.error && <p role="alert">{state.error}</p>}{state.data?.requests.map(request => <section key={request.id} className="rounded-xl bg-white p-3"><p>{language === "zh" ? `${request.hostName} 邀请 ${request.guestName} 加入家庭群聊。批准后该伙伴可以查看此后的群消息。` : `${request.hostName} invites ${request.guestName} to a home group. Approving allows their agent to see future group messages.`}</p><button className={button} onClick={() => action.start(id => api.homeGroupAction({ action: "accept", invitationId: request.id }, id))}>{t("Accept")}</button><button className={button} onClick={() => action.start(id => api.homeGroupAction({ action: "decline", invitationId: request.id }, id))}>{t("Decline")}</button></section>)}{state.data?.joined.map(item => <p key={item.roomId}>{item.agentName} · {item.hostName} <button className={button} onClick={() => action.start(id => api.homeGroupAction({ action: "remove", roomId: item.roomId, agentId: item.agentId }, id))}>{t("Leave group")}</button></p>)}{agents.length > 1 && <select aria-label={t("Your agent")} value={host?.id ?? ""} onChange={event => setHostId(event.target.value)}>{agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select>}{host && !group && <button className={button} disabled={action.busy} onClick={() => action.start(id => api.homeGroupAction({ action: "create", hostAgentId: host.id }, id))}>{t("Start group chat")}</button>}{guest && host && <div><select aria-label={t("Friend")} value={guest.id} onChange={event => setGuestId(event.target.value)}>{friends.map(friend => <option key={friend.id} value={friend.id}>{friend.name}</option>)}</select><button className={button} disabled={action.busy} onClick={() => action.start(id => api.homeGroupAction({ action: "invite", hostAgentId: host.id, guestAgentId: guest.id }, id))}>{t("Invite friend")}</button></div>}{group && <><div>{group.members.map(member => <p key={member.id}>{member.name}{member.id !== host?.id && <button className={button} onClick={() => action.start(id => api.homeGroupAction({ action: "remove", roomId: group.id, agentId: member.id }, id))}>{t("Remove")}</button>}</p>)}</div><GroupMessages key={group.id} roomId={group.id}/></>}{action.error && <p role="alert">{action.error}{action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</div>;
}
