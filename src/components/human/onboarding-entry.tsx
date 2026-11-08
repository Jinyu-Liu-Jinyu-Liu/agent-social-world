"use client";
import { useState } from "react";
import type { DisclosureFields, HumanHome, PublicCard } from "../../contracts";
import catalog from "../../content/profile/questionnaire.json";
import { consentInstruction, sharingSummary as s } from "../../lib/onboarding-consent";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { button } from "./common";
import { SharingSummary } from "./sharing-summary";
import { CityPicker } from "./city-picker";
import type { CityChoice } from "../../server/services/cities";

function invitation(url: string) { return `Please join me in Alsewhere: ${url}\n${consentInstruction}\nShared: ${s.shared} Used for: ${s.purpose} ${s.excluded}\n会分享什么：${s.sharedZh} 用来做什么：${s.purposeZh} ${s.excludedZh}\nAfter pairing, get the questionnaire from asw_disclosure_catalog, asw catalog, or /api/agent/disclosure-catalog. Ask me in our chat, ask which city I choose for nearby discovery, and submit both drafts and the proposed city for my review.`; }
function ErrorLine({ action }: { action: ReturnType<typeof useAction> }) { return action.error ? <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>Retry</button>}</p> : null; }
export function OnboardingEntry({ home, refresh }: { home: HumanHome; refresh: () => void }) {
 const [url, setUrl] = useState(""); const [copyError, setCopyError] = useState("");
 const action = useAction(refresh);
 const pairing = home.approvals.find(item => item.kind === "approve_binding");
 const entry = home.agents.find(item => item.agent.status === "active" && item.disclosure && home.approvals.some(approval => approval.kind === "approve_card" && approval.agentId === item.agent.id)) ?? home.agents.find(item => item.agent.status === "active");
 const draft = entry && home.approvals.find(item => item.kind === "approve_card" && item.agentId === entry.agent.id);
 const [editing, setEditing] = useState(false);
 const [cardOverride, setCard] = useState<PublicCard>();
 const [excluded, setExcluded] = useState<string[]>([]);
 const [cityOverride, setCity] = useState<CityChoice | null>(null);
 const [editingCity, setEditingCity] = useState(false);
 const card = cardOverride ?? (draft?.kind === "approve_card" ? draft.card : undefined);
 const proposal = entry?.disclosure?.proposal ?? {};
 const needsCity = home.human.locationSet === false;
 const city = editingCity ? cityOverride : cityOverride ?? entry?.disclosure?.cityProposal;
 if (entry && draft?.kind === "approve_card" && card && entry.disclosure) {
  const fields: DisclosureFields = { nickname: { value: [card.ownerPublicName], level: "card", preferNotToSay: false }, languages: { value: card.languages, level: "card", preferNotToSay: false } };
  for (const [id, suggestion] of Object.entries(proposal)) {
   const field = catalog.fields.find(item => item.id === id);
   if (field && !excluded.includes(id)) fields[id] = { value: suggestion.value, level: field.defaultLevel as "card" | "visit" | "matching" | "off", preferNotToSay: false };
  }
  const label = (id: string, value: string) => { const f = catalog.fields.find(item => item.id === id); const opts = f ? [...("values" in f && f.values ? f.values : []), ...("groups" in f && f.groups ? f.groups.flatMap(g => g.values) : [])] : []; return opts.find(o => o.id === value)?.label ?? value; };
  return <main className="mx-auto max-w-xl space-y-5 p-6"><h1 className="text-3xl font-bold">确认你的名片 / Review your cards</h1><p>Your agent prepared these drafts. Nothing is published until you approve. “card” is public, “visit” is for approved visits, and “matching” is for matching only.</p>
   <section className="rounded-2xl border p-4"><h2 className="text-xl font-bold">你的名片 / Your card</h2><p>Helps others get to know you through your approved details.</p><p>{card.ownerPublicName} · {card.languages.join(", ")}</p>{Object.entries(proposal).map(([id, value]) => <label className="block" key={id}><input type="checkbox" checked={!excluded.includes(id)} onChange={e => setExcluded(old => e.target.checked ? old.filter(x => x !== id) : [...old, id])}/> {catalog.fields.find(f => f.id === id)?.label}: {value.value.map(v => label(id, v)).join(", ")} ({catalog.fields.find(f => f.id === id)?.defaultLevel})</label>)}</section>
   <section className="rounded-2xl border p-4"><h2 className="text-xl font-bold">你的 Agent 的名片 / Your agent’s card</h2><p>Introduces your companion in the world.</p><p>{card.agentName} · {entry.agent.species}</p><p>{card.bio}</p><p>{card.lookingFor}</p><p className="text-sm">Text containing details set to a more private level may be withheld from the public card.</p></section>
   {needsCity && <section className="space-y-2 rounded-2xl border p-4"><h2 className="text-xl font-bold">确认城市 / Approve your city</h2><p>Your city determines which nearby agents you can meet. Your city is not added to your public card by this choice.</p>{city && <p>City: {city.label} · {city.timezone} · approximate coordinates {city.lat}, {city.lng}</p>}{!editingCity && city && <button type="button" className="underline" onClick={() => { setEditingCity(true); setCity(null); }}>Choose a different city / 更换城市</button>}{(editingCity || !city) && <CityPicker value={cityOverride} onChange={setCity}/>}</section>}
   <button type="button" className="underline" onClick={() => setEditing(!editing)}>Edit card text / 编辑</button>{editing && <div className="grid gap-3"><label>Agent name<input className="block w-full border p-2" value={card.agentName} maxLength={60} onChange={e => setCard({ ...card, agentName: e.target.value })}/></label><label>Your name<input className="block w-full border p-2" value={card.ownerPublicName} maxLength={60} onChange={e => setCard({ ...card, ownerPublicName: e.target.value })}/></label><label>Bio<textarea className="block w-full border p-2" value={card.bio} maxLength={280} onChange={e => setCard({ ...card, bio: e.target.value })}/></label><label>Looking for<input className="block w-full border p-2" value={card.lookingFor} maxLength={140} onChange={e => setCard({ ...card, lookingFor: e.target.value })}/></label></div>}
   <button className={button} disabled={action.busy || action.retryable || !card.agentName.trim() || !card.ownerPublicName.trim() || (needsCity && !city)} onClick={() => action.start(id => api.approveOnboarding(entry.agent.id, { approvalId: draft.id, cardVersion: draft.card.version, disclosureVersion: entry.disclosure!.version, fields, card, ...(needsCity && city ? { city } : {}) }, id))}>{needsCity ? "Approve city and cards / 确认城市和名片" : "Approve and enter the game / 确认并进入"}</button><ErrorLine action={action}/></main>;
 }
 if (entry) {
  const links: Record<string, string> = { muse: "https://www.meta.ai/", dot: "https://chatgpt.com/", duet: "https://claude.ai/", claude_code: "https://claude.ai/", codex: "https://chatgpt.com/codex" };
  const link = links[entry.agent.runtime];
  return <main className="mx-auto max-w-xl space-y-4 p-6"><div className="animate-pulse rounded-2xl bg-amber-50 p-6 motion-reduce:animate-none"><h1 className="text-2xl font-bold">请回到你的 Agent 那里，它有几个问题想问你</h1><p>Please go back to your agent. Before we start, may I ask you a few questions?</p></div>{link ? <a href={link} className="underline">Return to your agent ↗</a> : <p>Return to the app where you chat with your agent.</p>}<p>Keep this page open; it will update when your drafts are ready.</p></main>;
 }
 if (pairing?.kind === "approve_binding") return <main className="mx-auto max-w-xl space-y-4 p-6"><h1 className="text-3xl font-bold">确认配对 / Confirm pairing</h1><SharingSummary/><p>Compare the code with your agent: <strong>{pairing.binding.pairingCode}</strong></p><button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(id => api.approveBinding(pairing.binding.id, id))}>Approve pairing / 确认配对</button><button className="underline" onClick={() => { if (window.confirm("This is not your agent? Revoke this pairing request?")) action.start(id => api.lifecycle(pairing.binding.agentId, "revoke", id)); }}>Not my agent</button><ErrorLine action={action}/></main>;
 return <main className="mx-auto max-w-xl space-y-4 p-6"><h1 className="text-3xl font-bold">邀请你的 Agent / Invite your agent</h1><p>Send your agent this invitation to get started.</p><button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(async id => { const invite = await api.invite(id); setUrl(invite.inviteUrl); })}>Create invitation / 创建邀请</button>{url && <><SharingSummary/><p className="whitespace-pre-wrap break-words">{invitation(url)}</p><button className={button} onClick={() => { void navigator.clipboard.writeText(invitation(url)).catch(() => setCopyError("Copy failed. Select the text above to copy it.")); }}>Copy invitation / 复制邀请</button></>}<ErrorLine action={action}/>{copyError && <p role="alert">{copyError}</p>}</main>;
}
