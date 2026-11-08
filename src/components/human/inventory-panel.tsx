"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { useState } from "react";
import type { z } from "zod";
import type { InventoryAction, ItemDefinitionSchema } from "../../contracts/inventory";
import { recipes } from "../../content/items/catalog";
import { petUrl } from "./pets";
import { orderedWardrobeLayers, WardrobeAccessory } from "./wardrobe";
import { sceneImage } from "./place-scene";

type Definition = z.infer<typeof ItemDefinitionSchema>;
export type InventoryPanelItem = { id: string; location: string; quantity: number; definitionId: string; equippedSlot: string | null; source?: string; sourceActivity?: string; definition: Definition | null };
/** Shells supply an authenticated action handler and refresh their snapshot after successful writes. */
export function InventoryPanel({ items, pet, onAction }: { items: InventoryPanelItem[]; pet: number; onAction: (action: InventoryAction) => Promise<void> }) {
  const { t } = useLanguage();
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [recipient, setRecipient] = useState("");
  const [retryAction, setRetryAction] = useState<InventoryAction | null>(null);
  const equipped = orderedWardrobeLayers(items.flatMap(item => item.definition?.slot && item.equippedSlot === item.definition.slot ? [{ slot: item.definition.slot, definitionId: item.definitionId }] : []));
  const send = async (action: InventoryAction) => { setBusy(true); setError(""); try { await onAction(action); setRetryAction(null); } catch { setRetryAction(action); setError("The action could not be confirmed. Retry the same request."); } finally { setBusy(false); } };
  const key = () => crypto.randomUUID();
  return <section aria-label={t("Inventory and wardrobe")}><h2><StaticUI>Inventory and wardrobe</StaticUI></h2>
    <div aria-label={t("Wardrobe preview")} className="relative w-40" style={{ aspectRatio: "128 / 96" }}><img alt="" src={sceneImage("dressing_room")} className="absolute inset-0 h-full w-full [image-rendering:pixelated]"/><img className="relative" alt={t("Pet wardrobe preview")} src={petUrl(pet)} style={{ width: "100%", height: "100%", imageRendering: "pixelated" }}/>{equipped.map(layer => <WardrobeAccessory key={`${pet}:${layer.slot}:${layer.definitionId}`} layer={layer} pet={pet} preview/>)}</div>
    <p><StaticUI>Accessories are hidden while sleeping.</StaticUI></p>{error && <p role="alert">{error} {retryAction && <button type="button" disabled={busy} onClick={() => void send(retryAction)}><StaticUI>Retry</StaticUI></button>}</p>}
    <label><StaticUI>Friend agent ID</StaticUI>{" "}<input value={recipient} onChange={event => setRecipient(event.target.value)}/></label>
    <ul>{items.map(item => <li key={item.id}><strong>{item.definition?.name ?? "Unknown"}</strong> ×{item.quantity} · {item.location} · {item.definition?.rarity ?? "unknown"}{item.source && ` · from ${item.sourceActivity ?? item.source}`}{item.equippedSlot ? ` · ${item.equippedSlot}` : ""}
      <label>{" "}<StaticUI>Move</StaticUI>{" "}<select value={item.location} disabled={busy || !!retryAction} onChange={event => { const location = event.target.value as Extract<InventoryAction, { action: "move" }>["location"]; void send({ action: "move", itemId: item.id, location, idempotencyKey: key() }); }}><option value="inventory"><StaticUI>Inventory</StaticUI></option><option value="chest"><StaticUI>Chest</StaticUI></option><option value="closet"><StaticUI>Closet</StaticUI></option><option value="living_room"><StaticUI>Living room</StaticUI></option><option value="kitchen"><StaticUI>Kitchen</StaticUI></option><option value="bathroom"><StaticUI>Bathroom</StaticUI></option></select></label>
      {item.definition?.slot && <button type="button" disabled={busy || !!retryAction} onClick={() => void send(item.equippedSlot ? { action: "unequip", slot: item.definition!.slot!, idempotencyKey: key() } : { action: "equip", itemId: item.id, idempotencyKey: key() })}>{item.equippedSlot ? <StaticUI>{"Unequip"}</StaticUI> : <StaticUI>{"Equip"}</StaticUI>}</button>}
      {item.definition?.category === "dish" && <button type="button" disabled={busy || !!retryAction} onClick={() => void send({ action: "use", itemId: item.id, idempotencyKey: key() })}><StaticUI>Use</StaticUI></button>}
      <button type="button" disabled={busy || !!retryAction || !recipient.trim()} onClick={() => void send({ action: "give", itemId: item.id, recipientId: recipient.trim(), idempotencyKey: key() })}><StaticUI>Give</StaticUI></button>
    </li>)}</ul><h3><StaticUI>Recipes</StaticUI></h3>{Object.entries(recipes).map(([id, recipe]) => <button type="button" key={id} disabled={busy || !!retryAction} onClick={() => void send({ action: "craft", recipeId: id, idempotencyKey: key() })}><StaticUI>Craft</StaticUI>{" "}{recipe.name} ({recipe.station})</button>)}
  </section>;
}
