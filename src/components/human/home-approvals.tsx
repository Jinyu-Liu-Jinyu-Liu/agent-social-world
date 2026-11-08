"use client";
import { useState } from "react";
import type { HumanHome, OwnerApprovalItem } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { button } from "./common";
import { SharingSummary } from "./sharing-summary";
import { useLanguage } from "./language";
import { MeetingProfile } from "./meeting-profile";

export function Approval({ item, act, people }: { item: OwnerApprovalItem; people: NonNullable<HumanHome["people"]>; act: (fn: (id: string) => Promise<unknown>) => void }) {
 const { t } = useLanguage();
 if (item.kind === "approve_binding") { const person = people.find(p => p.id === item.binding.agentId); const name = person?.name ?? "Agent"; return <div className="space-y-3"><p className="font-semibold">{name} (@{item.binding.handle}){person ? ` · ${person.species}` : ""}</p><p>Pairing code: <strong className="text-3xl">{item.binding.pairingCode}</strong></p><div className="flex flex-wrap gap-2"><button className={button} onClick={() => act(id => api.approveBinding(item.binding.id, id))}>Approve {name} (@{item.binding.handle})</button><button className={button} onClick={() => { if (window.confirm("Revoke this agent?")) act(id => api.lifecycle(item.binding.agentId, "revoke", id)); }}>Not my agent</button></div></div>; }
 const extra = item.kind === "approve_card" ? { expectedVersion: item.card.version } : item.kind === "introduction" ? { snapshotHash: item.proposal.snapshotHash } : {};
 const label = (id: string) => { const person = people.find(p => p.id === id); return person ? `${person.name} (@${person.handle})` : "A participant"; };
 return <div className="space-y-2 rounded-xl bg-white p-3">{item.kind === "approve_card" ? <><p>Public card for {item.card.agentName}</p><p>{item.card.ownerPublicName} · {item.card.languages.join(", ")} · {item.card.interests.join(", ")}</p><p>{item.card.lookingFor}</p><p>{item.card.bio}</p></> : item.kind === "home_visit" ? <p>{label(item.request.hostAgentId)} wants to bring {label(item.request.guestAgentId)} home.</p> : <div><p>{t("Introduction")}: {item.proposal.snapshot.summary}</p><p>{t("Both humans must agree before the meeting opens.")}</p><p>{t("The meeting shows participant names and messages to all four participants. Messages are screened for contact details.")}</p>{item.ownShare && <><h3 className="font-semibold">{t("What you will share")}</h3><p>{t("Meeting participant name")}: {item.ownShare.ownerName} · {item.ownShare.agentName}</p><MeetingProfile share={item.ownShare}/></>}</div>}<div className="flex flex-wrap gap-2"><button className={button} onClick={() => act(id => api.decide(item.id, { decision: "accept", ...extra }, id))}>{item.kind === "home_visit" ? `Allow visit from ${label(item.request.guestAgentId)}` : item.kind === "approve_card" ? `Approve public card for ${item.card.agentName}` : t("Agree to meet together")}</button><button className={button} onClick={() => act(id => api.decide(item.id, { decision: "decline", ...extra }, id))}>{item.kind === "home_visit" ? "Not now" : t("Decline")}</button></div></div>;
}
export function CardEditor({ agentId, name, ownerName, card, binding, approval, refresh }: { agentId: string; name: string; ownerName: string; card: HumanHome["agents"][number]["card"]; binding?: Extract<OwnerApprovalItem, { kind: "approve_binding" }>; approval?: Extract<OwnerApprovalItem, { kind: "approve_card" }>; refresh: () => void }) {
 const initial = approval?.card ?? card;
 const [agentName, setAgentName] = useState(initial?.agentName ?? name);
 const [publicName, setPublicName] = useState(initial?.ownerPublicName ?? ownerName);
 const [languages, setLanguages] = useState<string[]>(initial?.languages ?? []);
 const [interests, setInterests] = useState(initial?.interests.join(", ") ?? "");
 const [bio, setBio] = useState(initial?.bio ?? ""); const [lookingFor, setLookingFor] = useState(initial?.lookingFor ?? "");
 const action = useAction(refresh);
 const save = () => action.start(async id => {
  if (binding) await api.approveBinding(binding.binding.id, `${id}-binding`);
  await api.saveCard(agentId, { expectedVersion: (approval?.card ?? card)?.version ?? 1, card: { agentName, ownerPublicName: publicName, languages, interests: interests.split(",").map(x => x.trim()).filter(Boolean), bio, lookingFor, version: (approval?.card ?? card) ? (approval?.card ?? card)!.version + 1 : 1, status: "draft", approvedAt: null } }, `${id}-card`);
 });
 return <div className="space-y-3">{binding && <SharingSummary/>}{binding && <p className="font-semibold">{name} (@{binding.binding.handle})</p>}<p>{binding ? `Pairing code: ${binding.binding.pairingCode}` : card ? `Card: ${card.status} version ${card.version}` : "Your agent needs a public card to meet others."}</p>
 {approval && <div className="rounded-xl bg-white p-3"><p>Review version {approval.card.version}: {approval.card.agentName} · {approval.card.ownerPublicName} · {approval.card.languages.join(", ")} · {approval.card.interests.join(", ")}</p><p>{approval.card.bio}</p><p>{approval.card.lookingFor}</p><button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(id => api.decide(approval.id, { decision: "accept", expectedVersion: approval.card.version }, id))}>Publish this card</button></div>}
 <label className="block">Agent name <input className="block w-full rounded border p-2" maxLength={60} value={agentName} onChange={e => setAgentName(e.target.value)}/></label>
 <label className="block">Owner public name <input className="block w-full rounded border p-2" maxLength={60} value={publicName} onChange={e => setPublicName(e.target.value)}/></label>
 <fieldset><legend>Languages (choose at least one)</legend>{["English", "Chinese", "Spanish", "French", "Japanese", "Korean"].map(language => <label key={language} className="mr-4 inline-block"><input type="checkbox" checked={languages.includes(language)} onChange={e => setLanguages(e.target.checked ? [...languages, language] : languages.filter(x => x !== language))}/> {language}</label>)}</fieldset>
 <label className="block">Interests (up to 10, comma-separated) <input className="block w-full rounded border p-2" value={interests} onChange={e => setInterests(e.target.value)}/></label>
 <label className="block">Bio (optional) <textarea className="block w-full rounded border p-2" maxLength={280} value={bio} onChange={e => setBio(e.target.value)}/></label>
 <label className="block">Looking for (optional) <input className="block w-full rounded border p-2" maxLength={140} value={lookingFor} onChange={e => setLookingFor(e.target.value)}/></label>
 <button className={button} disabled={action.busy || action.retryable || !agentName.trim() || !publicName.trim() || !languages.length} onClick={save}>{binding ? `Approve ${name} and save card` : "Save card draft"}</button>
 {binding && <button className={button} onClick={() => { if (window.confirm("Revoke this agent?")) action.start(id => api.lifecycle(agentId, "revoke", id)); }}>Not my agent</button>}
 {action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>Retry</button>}</p>}</div>;
}
