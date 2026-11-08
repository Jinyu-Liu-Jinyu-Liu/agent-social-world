"use client";
import { useEffect, useState } from "react";
import type { HumanHome } from "../../contracts";
import { WardrobeSlotSchema, type WardrobeSlot } from "../../contracts/inventory";
import { PET_NAMES, petUrl } from "./pets";
import catalog from "../../content/shop/penny-grid.catalog.json";
import { orderedWardrobeLayers, WardrobeAccessory } from "./wardrobe";
import { UI, useLanguage } from "./language";

type Owned = { id: string; definitionId: string; equippedSlot: string | null; definition: { name: string; slot?: WardrobeSlot } | null };
type Snapshot = { agentId: string; name: string; petLook: number; promptPending: boolean; items: Owned[] };
type Draft = { petLook: number; slots: Partial<Record<WardrobeSlot, string | null>> };
export function DressingPanel({ agents, initialAgentId, onDone }: { agents: HumanHome["agents"]; initialAgentId?: string; onDone?: () => void }) {
 const { language, t } = useLanguage();
 const active = agents.filter(entry => entry.agent.status === "active");
 const [id, setId] = useState(initialAgentId ?? active[0]?.agent.id ?? "");
 const [snapshot, setSnapshot] = useState<Snapshot>(); const [draft, setDraft] = useState<Draft>();
 const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [pending, setPending] = useState<{ key: string; body: object }>();
 useEffect(() => { let live = true; if (!id) return; fetch(`/api/human/appearance?agentId=${encodeURIComponent(id)}`, { cache: "no-store" }).then(async response => { if (!response.ok) throw Error("Could not load the wardrobe."); return response.json() as Promise<Snapshot>; }).then(data => { if (!live) return; setSnapshot(data); setDraft({ petLook: data.petLook, slots: Object.fromEntries(WardrobeSlotSchema.options.map(slot => [slot, data.items.find(item => item.equippedSlot === slot)?.id ?? null])) }); setError(""); }).catch(() => { if (live) { setSnapshot(undefined); setError("Could not load the wardrobe."); } }); return () => { live = false; }; }, [id]);
 const send = async (request: { key: string; body: object }) => { setBusy(true); setError(""); try { const response = await fetch("/api/human/appearance", { method: "PATCH", headers: { "Content-Type": "application/json", "Idempotency-Key": request.key }, body: JSON.stringify(request.body) }); if (!response.ok) { const detail = await response.json().catch(() => null); throw Error(detail?.message ?? "Could not save the look."); } setPending(undefined); onDone?.(); } catch (e) { setPending(request); setError(e instanceof Error ? e.message : "Could not save the look."); } finally { setBusy(false); } };
 const submit = (change?: Draft) => void send({ key: crypto.randomUUID(), body: { agentId: id, ...(change ? { change } : {}), dismissPrompt: true } });
 return <section aria-label="Dressing Room"><h2><UI>Dressing Room</UI></h2>{active.length > 1 && <label>Agent <select value={id} onChange={e => { setId(e.target.value); setSnapshot(undefined); setDraft(undefined); setPending(undefined); }}>{active.map(entry => <option key={entry.agent.id} value={entry.agent.id}>{entry.agent.name}</option>)}</select></label>}
 {snapshot && draft ? <><p>{snapshot.promptPending ? t("Choose a look for your agent") : language === "zh" ? `${snapshot.name} 的造型` : `${snapshot.name}’s look`}</p><div aria-label="Mirror preview" className="relative w-40" style={{ aspectRatio: "128 / 96" }}><img src={petUrl(draft.petLook)} alt={`${snapshot.name} mirror preview`} className="h-full w-full" style={{ imageRendering: "pixelated" }}/>{orderedWardrobeLayers(WardrobeSlotSchema.options.flatMap(slot => { const item = snapshot.items.find(row => row.id === draft.slots[slot]); return item ? [{ slot, definitionId: item.definitionId }] : []; })).map(layer => <WardrobeAccessory key={`${draft.petLook}:${layer.slot}:${layer.definitionId}`} layer={layer} pet={draft.petLook} preview/>)}</div>
 <fieldset><legend><UI>Choose a look</UI></legend><div className="grid grid-cols-3 gap-2">{PET_NAMES.map((name, index) => <label key={name} className="rounded border p-1"><input type="radio" name="pet-look" checked={draft.petLook === index} onChange={() => setDraft({ ...draft, petLook: index })}/><img src={petUrl(index)} alt="" className="w-16"/>{name}</label>)}</div></fieldset>
 {WardrobeSlotSchema.options.map(slot => <label key={slot} className="block capitalize">{slot} <select value={draft.slots[slot] ?? ""} onChange={event => setDraft({ ...draft, slots: { ...draft.slots, [slot]: event.target.value || null } })}><option value="">{t("None")}</option>{snapshot.items.filter(item => item.definition?.slot === slot).map(item => <option key={item.id} value={item.id}>{t(catalog.items.find(product => product.definitionId === item.definitionId)?.name ?? item.definition?.name ?? item.definitionId)}</option>)}</select></label>)}
 <button type="button" disabled={busy || !!pending} onClick={() => submit(draft)}><UI>Save look</UI></button> {snapshot.promptPending && <button type="button" disabled={busy || !!pending} onClick={() => submit()}><UI>Skip for now</UI></button>}</> : !error && <p><UI>Loading wardrobe…</UI></p>}
 {error && <p role="alert">{error} {pending && <button type="button" disabled={busy} onClick={() => void send(pending)}>Retry</button>}</p>}</section>;
}
