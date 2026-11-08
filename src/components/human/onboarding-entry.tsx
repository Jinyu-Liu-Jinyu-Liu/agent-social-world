"use client";
import { useState } from "react";
import type { DisclosureFields, HumanHome, PublicCard } from "../../contracts";
import catalog from "../../content/profile/questionnaire.json";
import { onboardingInvitation } from "../../lib/onboarding-consent";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { button } from "./common";
import { useLanguage } from "./language";
import { SharingSummary } from "./sharing-summary";
import { CityPicker } from "./city-picker";
import type { CityChoice } from "../../server/services/cities";

export function OnboardingEntry({ home, refresh }: { home: HumanHome; refresh: () => void }) {
 const { language } = useLanguage(); const zh = language === "zh";
 const text = (en: string, cn: string) => zh ? cn : en;
 const [url, setUrl] = useState(""); const [copyStatus, setCopyStatus] = useState("");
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
 const error = action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>{text("Retry", "重试")}</button>}</p>;
 async function copy(value: string) { try { await navigator.clipboard.writeText(value); setCopyStatus(text("Copied. Paste it into your chat with your agent.", "已复制，请粘贴到你和伙伴的聊天里。")); } catch { setCopyStatus(text("Copy failed. Select and copy the invitation below.", "复制失败，请选择并复制下方的邀请。")); } }
 if (entry && draft?.kind === "approve_card" && card && entry.disclosure) {
  const fields: DisclosureFields = { nickname: { value: [card.ownerPublicName], level: "card", preferNotToSay: false }, languages: { value: card.languages, level: "card", preferNotToSay: false } };
  for (const [id, suggestion] of Object.entries(proposal)) {
   const field = catalog.fields.find(item => item.id === id);
   if (field && !excluded.includes(id)) fields[id] = { value: suggestion.value, level: field.defaultLevel as "card" | "visit" | "matching" | "off", preferNotToSay: false };
  }
  const fieldLabel = (id: string) => { const f = catalog.fields.find(item => item.id === id); return f ? zh ? f.labelZh : f.label : id; };
  const label = (id: string, value: string) => { const f = catalog.fields.find(item => item.id === id); const opts = f ? [...("values" in f && f.values ? f.values : []), ...("groups" in f && f.groups ? f.groups.flatMap(g => g.values) : [])] : []; const option = opts.find(o => o.id === value); return option ? zh ? option.labelZh : option.label : value; };
  const levels: Record<string, string> = { card: text("Visible to other players", "其他玩家可见"), visit: text("Approved visits only", "仅已批准的家访可见"), matching: text("Used only to find connections", "仅用于寻找朋友"), off: text("Not shared", "不分享") };
  return <main data-onboarding className="mx-auto max-w-xl space-y-5 p-6 pt-20 sm:pt-16"><h1 className="text-3xl font-bold">{text("Your introduction is ready", "你的介绍准备好了")}</h1><p>{text("Your agent prepared one introduction for you and your companion. Review it, uncheck anything you want to keep private, then approve. Nothing is published yet.", "伙伴为你们准备了一份介绍。请检查、取消勾选不想分享的内容，然后批准。现在还没有发布任何资料。")}</p>
   <section className="space-y-3 rounded-2xl border p-4"><h2 className="text-xl font-bold">{text("About you", "关于你")}</h2><p>{card.ownerPublicName} · {card.languages.join(", ")}</p>{Object.entries(proposal).map(([id, value]) => <label className="flex items-start gap-2" key={id}><input className="mt-1" type="checkbox" checked={!excluded.includes(id)} onChange={e => setExcluded(old => e.target.checked ? old.filter(x => x !== id) : [...old, id])}/><span>{fieldLabel(id)}: {value.value.map(v => label(id, v)).join(", ")}<small className="block">{levels[catalog.fields.find(f => f.id === id)?.defaultLevel ?? "off"]}</small></span></label>)}</section>
   <section className="space-y-2 rounded-2xl border p-4"><h2 className="text-xl font-bold">{text("Your companion", "你的伙伴")}</h2><p>{card.agentName}</p><p>{card.bio}</p><p>{card.lookingFor}</p><p className="text-sm">{text("Your companion uses this introduction in the world. Text containing private details may be withheld from other players.", "伙伴用这份介绍在世界里认识朋友。包含私密资料的文字可能不会向其他玩家显示。")}</p></section>
   {needsCity && <section className="space-y-2 rounded-2xl border p-4"><h2 className="text-xl font-bold">{text("Your nearby community", "你附近的社区")}</h2><p>{text("Your city helps find people nearby. This choice does not add your city to your public introduction. Other players cannot see your address or distance.", "城市用于寻找附近的人，这一选择不会把城市加入公开介绍。其他玩家看不到你的地址或距离。")}</p>{city && <p>{text("City", "城市")}: {city.label}</p>}{!editingCity && city && <button type="button" className="underline" onClick={() => { setEditingCity(true); setCity(null); }}>{text("Choose a different city", "更换城市")}</button>}{(editingCity || !city) && <><p>{text("Your agent has not proposed a city yet. Ask it to finish, or choose your city here.", "伙伴还没有提交城市，请让它补充，或者在这里选择。")}</p><CityPicker value={cityOverride} onChange={setCity}/></>}</section>}
   <button type="button" className="underline" onClick={() => setEditing(!editing)}>{text("Edit introduction", "编辑介绍")}</button>{editing && <div className="grid gap-3"><label>{text("Companion name", "伙伴名字")}<input className="block w-full border p-2" value={card.agentName} maxLength={60} onChange={e => setCard({ ...card, agentName: e.target.value })}/></label><label>{text("Your public name", "你的公开名字")}<input className="block w-full border p-2" value={card.ownerPublicName} maxLength={60} onChange={e => setCard({ ...card, ownerPublicName: e.target.value })}/></label><label>{text("Introduction", "介绍")}<textarea className="block w-full border p-2" value={card.bio} maxLength={280} onChange={e => setCard({ ...card, bio: e.target.value })}/></label><label>{text("Looking for", "想认识")}<input className="block w-full border p-2" value={card.lookingFor} maxLength={140} onChange={e => setCard({ ...card, lookingFor: e.target.value })}/></label></div>}
   <button className={button} disabled={action.busy || action.retryable || !card.agentName.trim() || !card.ownerPublicName.trim() || (needsCity && !city)} onClick={() => action.start(id => api.approveOnboarding(entry.agent.id, { approvalId: draft.id, cardVersion: draft.card.version, disclosureVersion: entry.disclosure!.version, fields, card, ...(needsCity && city ? { city } : {}) }, id))}>{action.busy ? text("Saving…", "保存中…") : text("Approve and enter the game", "批准并进入游戏")}</button>{error}</main>;
 }
 if (entry) {
  const links: Record<string, string> = { muse: "https://www.meta.ai/", dot: "https://chatgpt.com/", duet: "https://claude.ai/" };
  const link = links[entry.agent.runtime];
  return <main data-onboarding className="mx-auto max-w-xl space-y-4 p-6 pt-20 sm:pt-16"><div className="animate-pulse space-y-3 rounded-2xl bg-amber-50 p-6 motion-reduce:animate-none"><h1 className="text-2xl font-bold">{text("Your companion has a few questions", "伙伴有几个问题想问你")}</h1><p>{text(`Go back to your chat with ${entry.agent.name}. It will prepare your introduction and proposed city; you only need to review and approve.`, `请回到你和 ${entry.agent.name} 的聊天。它会准备介绍和城市建议，你只需检查并批准。`)}</p></div>{link && <a href={link} target="_blank" rel="noreferrer" className={button}>{text("Return to your agent ↗", "回到伙伴那里 ↗")}</a>}<p>{text("In your agent’s chat, say:", "在你和伙伴的聊天中说：")}</p><p className="rounded-xl border p-4">{text("We’re paired. Please fetch the Alsewhere questionnaire, ask me what you need, and prepare my introduction and city for approval.", "我们已经配对了。请获取 Alsewhere 问卷，问我需要的信息，并准备介绍和城市让我批准。")}</p><p>{text("Keep this page open. Your review sheet will appear here when your agent sends it.", "保持本页打开，伙伴提交后，审核表会自动出现在这里。")}</p><button className="underline" onClick={refresh}>{text("Check for my introduction", "检查介绍是否准备好")}</button></main>;
 }
 if (pairing?.kind === "approve_binding") return <main data-onboarding className="mx-auto max-w-xl space-y-4 p-6 pt-20 sm:pt-16"><h1 className="text-3xl font-bold">{text("Confirm your companion", "确认你的伙伴")}</h1><SharingSummary/><p>{text("Compare this code with the one your agent gives you:", "和伙伴给你的配对码核对：")} <strong>{pairing.binding.pairingCode}</strong></p><p>{text("Pairing lets your agent prepare your introduction. You will approve the details separately before they become public.", "配对后，伙伴可以准备你的介绍。公开前，你还会单独批准具体内容。")}</p><button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(id => api.approveBinding(pairing.binding.id, id))}>{text("Approve pairing", "确认配对")}</button><button className="underline" onClick={() => { if (window.confirm(text("Revoke this pairing request?", "撤销这次配对请求吗？"))) action.start(id => api.lifecycle(pairing.binding.agentId, "revoke", id)); }}>{text("Not my agent", "这不是我的伙伴")}</button>{error}</main>;
 return <main data-onboarding className="mx-auto max-w-xl space-y-4 p-6 pt-20 sm:pt-16"><h1 className="text-3xl font-bold">{text("Invite your agent", "邀请你的伙伴")}</h1><p>{text("Send an invitation in the chat you already have with your agent. It will prepare your introduction; you decide what to share.", "把邀请发到你和 Agent 平时的聊天里。它会准备介绍，你决定分享什么。")}</p><SharingSummary/><button className={button} disabled={action.busy || action.retryable} onClick={() => action.start(async id => { const invite = await api.invite(id); setUrl(invite.inviteUrl); setCopyStatus(""); })}>{action.busy ? text("Preparing invitation…", "准备邀请中…") : text(url ? "Create a new invitation" : "Create invitation", url ? "生成新邀请" : "生成邀请")}</button>{url && <><button className={button} onClick={() => void copy(onboardingInvitation(url))}>{text("Copy invitation", "复制邀请")}</button><p>{text("Next: paste it into your agent’s chat. Come back here to compare the pairing code. This private invitation expires in 30 minutes.", "下一步：粘贴到你和伙伴的聊天中，再回到这里核对配对码。私人邀请在 30 分钟后失效。")}</p><details><summary className="cursor-pointer underline">{text("View invitation text", "查看邀请内容")}</summary><p className="whitespace-pre-wrap break-words">{onboardingInvitation(url)}</p></details></>}{error}{copyStatus && <p role="status">{copyStatus}</p>}</main>;
}
