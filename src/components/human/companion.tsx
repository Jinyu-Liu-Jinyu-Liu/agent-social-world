"use client";
import { useRef } from "react";
import type { HumanHome } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { usePoll } from "../../lib/api/use-poll";
import { Approval, CardEditor } from "./home-approvals";
import { HomeDirectChat } from "./home-direct-chat";
import { isActive } from "./pets";
import { button, Card } from "./common";
import { useLanguage } from "./language";

/** Messages are untrusted text; only separate, authenticated approval controls change permissions. */
export function Companion({ home, refresh }: { home: HumanHome; refresh: () => void }) {
 const { t, language } = useLanguage();
 const agents = home.agents.filter(entry => isActive(home, entry.agent.id)).map(entry => entry.agent);
 const people = [...home.agents.map(entry => entry.agent), ...(home.people ?? [])];
 const groups = usePoll(api.homeGroups, 4000);
 const action = useAction(() => { refresh(); void groups.refresh(); });
 const pending = home.approvals;
 const approvalSection = useRef<HTMLElement>(null);
 const approvalCount = pending.length + (groups.data?.requests.length ?? 0);
 return <section className="space-y-4" aria-label={t("Companion channel")}>
  <p className="text-sm">{t("Your companion can talk with you here, wherever you are in the world.")}</p>
  {!!approvalCount && <button type="button" className={button} onClick={() => { approvalSection.current?.scrollIntoView({ block: "start" }); approvalSection.current?.focus(); }}>{language === "zh" ? `查看 ${approvalCount} 项待处理审批` : `Review ${approvalCount} pending ${approvalCount === 1 ? "approval" : "approvals"}`}</button>}
  <HomeDirectChat agents={agents}/>
  <section ref={approvalSection} tabIndex={-1} aria-label={t("Companion approvals")} className="space-y-3 border-t border-[#d4c4a3] pt-3">
   <h2 className="font-serif text-xl">{t("Approvals")}</h2>
   <p className="text-sm">{t("Messages are conversation. Only the controls below grant approval.")}</p>
   {pending.map(item => {
    if (item.kind === "approve_binding") {
     const entry = home.agents.find(a => a.agent.id === item.binding.agentId);
     return <Card key={item.id} title="Pairing request"><CardEditor agentId={item.binding.agentId} name={entry?.agent.name ?? "Agent"} ownerName={home.human.publicName} card={entry?.card} binding={item} refresh={refresh}/></Card>;
    }
    if (item.kind === "approve_card") return <Card key={item.id} title="Public card approval"><Approval item={item} act={action.start} people={people}/></Card>;
    return <Card key={item.id} title={item.kind === "home_visit" ? "Home visit" : "Introduction"}><Approval item={item} act={action.start} people={people}/></Card>;
   })}
   {groups.data?.requests.map(request => <Card key={request.id} title={t("Group invitation")}><p>{language === "zh" ? `${request.hostName} 邀请 ${request.guestName} 加入家庭群聊。批准后该伙伴可以查看此后的群消息。` : `${request.hostName} invites ${request.guestName} to a home group. Approving lets that agent see future group messages.`}</p><button type="button" className={button} disabled={action.busy || action.retryable} onClick={() => action.start(id => api.homeGroupAction({ action: "accept", invitationId: request.id }, id))}>{t("Accept")}</button><button type="button" className={button} disabled={action.busy || action.retryable} onClick={() => action.start(id => api.homeGroupAction({ action: "decline", invitationId: request.id }, id))}>{t("Decline")}</button></Card>)}
   {!pending.length && groups.data && !groups.data.requests.length && <p>{t("No approvals waiting.")}</p>}
   {groups.error && <p role="alert">{groups.error} <button type="button" onClick={() => void groups.refresh()}>{t("Retry")}</button></p>}
   {action.error && <p role="alert">{action.error} {action.retryable && <button type="button" onClick={action.retry}>{t("Retry")}</button>}</p>}
  </section>
 </section>;
}
