"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OwnedWardrobeResponseSchema, type HumanHome } from "../../contracts";
import catalog from "../../content/shop/penny-grid.catalog.json";
import slots from "../../../public/assets/penny-kit/home/closet-slots.json";
import { useGamePanels } from "./game-shell";
import { useNight } from "./place-scene";
import { useLanguage } from "./language";
import styles from "./closet.module.css";
import type { z } from "zod";
type Row = z.infer<typeof OwnedWardrobeResponseSchema>["items"][number];
export function Closet({ agentId, home }: { agentId: string; home: HumanHome }) {
 const { panel, open } = useGamePanels(); const { t } = useLanguage(); const night = useNight(home); const dialog = useRef<HTMLDialogElement>(null);
 const [mounted, setMounted] = useState(false); const [rows, setRows] = useState<Row[] | null>(null); const [error, setError] = useState(""); const [selected, setSelected] = useState<string | null>(null); const [retry, setRetry] = useState(0);
 useEffect(() => { const timer = setTimeout(() => setMounted(true), 0); return () => clearTimeout(timer); }, []);
 useEffect(() => { if (!mounted || !dialog.current) return; if (panel === "closet" && !dialog.current.open) dialog.current.showModal(); else if (panel !== "closet" && dialog.current.open) dialog.current.close(); }, [mounted, panel]);
 useEffect(() => { if (panel !== "closet") return; let active = true; const controller = new AbortController(); const reset = setTimeout(() => { setRows(null); setSelected(null); setError(""); void fetch(`/api/human/wardrobe?agentId=${encodeURIComponent(agentId)}`, { credentials:"same-origin", cache:"no-store", signal:controller.signal }).then(async response => { if (!response.ok) { const value = await response.json().catch(() => null); throw Error(value?.error?.message ?? "Wardrobe unavailable."); } return OwnedWardrobeResponseSchema.parse(await response.json()); }).then(value => { if (active && value.agentId === agentId) setRows(value.items); }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Wardrobe unavailable."); }); }, 0); return () => { clearTimeout(reset); active = false; controller.abort(); }; }, [agentId,panel,retry]);
 const grouped = new Map<string, Row[]>(); for (const row of rows ?? []) grouped.set(row.definitionId, [...(grouped.get(row.definitionId) ?? []),row]);
 const current = selected ? grouped.get(selected) : undefined; const product = catalog.items.find(item => item.definitionId === selected);
 if (!mounted) return null;
 return createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby="closet-title" onCancel={e => {e.preventDefault();open(null);}}><header className={styles.header}><h2 id="closet-title">{t("Wardrobe")}</h2><button onClick={()=>open(null)} aria-label={t("Close")}>×</button></header>
 <div className={styles.scene}><img src="/assets/penny-kit/home/closet-inside-day.png" alt=""/><img src="/assets/penny-kit/home/closet-inside-night.png" alt="" style={{opacity:night}}/><svg aria-hidden="true" className={styles.filter}><filter id="closet-night"><feComponentTransfer><feFuncR type="linear" slope="0.74"/><feFuncG type="linear" slope="0.64"/><feFuncB type="linear" slope="0.57"/></feComponentTransfer></filter></svg>
 {catalog.items.map(item => { const group=grouped.get(item.definitionId); const slot=slots[item.id as keyof typeof slots]; if (!group || !slot) return null; const size=Math.round(128*slot.scale), left=Math.round(slot.xPct*1086/100-size/2), top=Math.round(slot.yPct*724/100-size); return <button key={item.id} className={styles.item} style={{left:`${left/1086*100}%`,top:`${top/724*100}%`,width:`${size/1086*100}%`,height:`${size/724*100}%`}} aria-label={`${t(item.name)} ×${group.reduce((n,r)=>n+r.quantity,0)}`} aria-pressed={selected===item.definitionId} onClick={()=>setSelected(item.definitionId)}><img src={item.image} alt=""/><img src={item.image} alt="" style={{filter:"url(#closet-night)",opacity:night}}/><span>×{group.reduce((n,r)=>n+r.quantity,0)}</span></button>; })}</div>
 <div className={styles.details}>{!rows && !error && <p>{t("Loading wardrobe…")}</p>}{error && <p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>{t("Retry")}</button></p>}{rows?.length===0 && <p>{t("Your wardrobe is empty.")}</p>}{current && product && <img src={product.image} alt="" width={64} height={64}/>} {current && <p><strong>{product ? t(product.name) : selected}</strong> · ×{current.reduce((n,r)=>n+r.quantity,0)} · {current.some(r=>r.equippedSlot) ? t("Equipped") : t("Not equipped")} · {current.map(r=>r.location).join(", ")}</p>}{rows && [...grouped].filter(([id]) => !catalog.items.some(item=>item.definitionId===id)).map(([id,group])=><button key={id} onClick={()=>setSelected(id)}>{id} ×{group.reduce((n,r)=>n+r.quantity,0)}</button>)}</div></dialog>,document.body);
}
