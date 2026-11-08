"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { z } from "zod";
import catalog from "../../content/shop/penny-grid.catalog.json";
import { useGamePanels } from "./game-shell";
import { useLanguage } from "./language";
import styles from "./shop-grid.module.css";


const schema = z.object({ balance: z.number().int().nonnegative(), items: z.array(z.object({ id: z.string(), name: z.string(), price: z.number().int().positive() })) });
type Data = z.infer<typeof schema>;
type Product = typeof catalog.items[number] & { price: number };
type Operation = { agentId: string; item: Product; key: string };
async function readShop(agentId: string) {
 const response = await fetch(`/api/human/shop?agentId=${encodeURIComponent(agentId)}`, { credentials: "same-origin", cache: "no-store" });
 if (!response.ok) { const value = await response.json().catch(() => null); throw Error(value?.error?.message ?? "Shop unavailable."); }
 return schema.parse(await response.json());
}
export function ShopPanel({ agentId, onPurchased }: { agentId: string; onPurchased?: () => void }) {
 const { panel, open } = useGamePanels(); const { t } = useLanguage(); const visible = panel === "shop";
 const dialog = useRef<HTMLDialogElement>(null); const viewport = useRef<HTMLDivElement>(null); const generation = useRef(0); const currentAgent = useRef(agentId);
 const inFlight = useRef(false); const uncertain = useRef(false); const [mounted, setMounted] = useState(false); const [data, setData] = useState<Data | null>(null); const [selected, setSelected] = useState("hat"); const [category, setCategory] = useState("All");
 const [operation, setOperation] = useState<Operation | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [success, setSuccess] = useState(""); const [retryable, setRetryable] = useState(false);
 const load = useCallback(async () => { const sequence = ++generation.current; const result = await readShop(agentId); if (sequence === generation.current && currentAgent.current === agentId) { setData(result); setSelected(old => result.items.some(item => item.id === old && catalog.items.some(p => p.definitionId === old)) ? old : catalog.items.find(p => result.items.some(item => item.id === p.definitionId))?.definitionId ?? ""); } return result; }, [agentId]);
 useEffect(() => { const timer = setTimeout(() => setMounted(true), 0); return () => clearTimeout(timer); }, []);
 useEffect(() => { currentAgent.current = agentId; generation.current++; }, [agentId]);
 useEffect(() => { if (!mounted || !dialog.current) return; const node = dialog.current; if (visible && !node.open) node.showModal(); else if (!visible && node.open) node.close(); }, [visible, mounted]);
 useEffect(() => { if (!visible) { if (!inFlight.current && !uncertain.current) { const timer = setTimeout(() => setOperation(null), 0); return () => clearTimeout(timer); } return; } void load().catch(e => { if (currentAgent.current === agentId) setError(e instanceof Error ? e.message : "Shop unavailable."); }); return () => { generation.current++; }; }, [visible, agentId, load]);
 const products = catalog.items.flatMap(p => { const item = data?.items.find(i => i.id === p.definitionId); return item ? [{ ...p, price: item.price }] : []; });
 const choice = products.find(p => p.definitionId === selected);
 async function preview() { if (!choice || inFlight.current) return; setError(""); setBusy(true); try { const fresh = await load(); if (currentAgent.current !== agentId) return; const price = fresh.items.find(i => i.id === choice.definitionId)?.price; if (!price || price !== choice.price) { setError("The item or price changed. Please review the updated catalog."); return; } setOperation({ agentId, item: { ...choice, price }, key: crypto.randomUUID() }); } catch (e) { setError(e instanceof Error ? e.message : "Unable to refresh price."); } finally { setBusy(false); } }
 async function confirm(op: Operation) { if (inFlight.current || op.agentId !== currentAgent.current) return; inFlight.current = true; setBusy(true); setError(""); setRetryable(false);
  try { const res = await fetch("/api/human/shop", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "purchase", input: { agentId: op.agentId, definitionId: op.item.definitionId, idempotencyKey: op.key } }) });
   const body: unknown = await res.json().catch(() => null); if (!res.ok) { const failure = z.object({ error: z.object({ message: z.string(), retryable: z.boolean() }) }).safeParse(body); if (!failure.success) throw Error("Invalid purchase response. Retry to check its result."); if (op.agentId === currentAgent.current) { setError(failure.data.error.message); setRetryable(failure.data.error.retryable); uncertain.current = failure.data.error.retryable; if (!failure.data.error.retryable) { uncertain.current = false; setOperation(null); void load().catch(() => {}); } } return; }
   if (!z.object({ summary: z.string() }).safeParse(body).success) throw Error("Invalid purchase response. Retry to check its result.");
   if (op.agentId === currentAgent.current) { uncertain.current = false; setOperation(null); setSuccess(`${op.item.name} purchased.`); try { await load(); onPurchased?.(); } catch { setError("Purchase succeeded, but the shop could not refresh. Reopen to refresh."); } }
  } catch (e) { if (op.agentId === currentAgent.current) { setError(e instanceof Error ? e.message : "Purchase could not be confirmed."); uncertain.current = true; setRetryable(true); } } finally { inFlight.current = false; setBusy(false); }
 }
 if (!mounted) return null;
 return createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby="shop-title" onCancel={e => { e.preventDefault(); open(null); }}><div className={styles.layout}>
  <header className={styles.header}><h2 id="shop-title">{t("Little Shop")} <span>₳</span></h2><span>{data ? `₳${data.balance}` : ""}</span><button className={styles.close} aria-label={t("Close")} onClick={() => open(null)}>×</button></header>
  {operation ? <><div className={styles.confirmation}><img src={operation.item.image} alt=""/><h3>{t(operation.item.name)}</h3><strong>₳{operation.item.price}</strong><p>{t("Confirm purchase?")}</p>{error && <p role="alert">{error}</p>}</div><footer className={styles.footer}><button className={styles.secondary} disabled={busy || retryable} onClick={() => setOperation(null)}>{t("Back")}</button><button className={styles.primary} disabled={busy} onClick={() => void confirm(operation)}>{busy ? t("Processing…") : retryable ? t("Retry") : t("Confirm")}</button></footer></> : <><nav className={styles.categories} aria-label={t("Categories")}>{["All", "Hats", "Clothes", "Accessories", "Decor"].map(c => <button key={c} aria-pressed={category === c} onClick={() => { setCategory(c); if (viewport.current) viewport.current.scrollTop = 0; }}>{t(c)}</button>)}</nav><div className={styles.viewport} ref={viewport}>{error && <p role="alert">{error} <button onClick={() => void load().then(() => setError("")).catch(e => setError(e.message))}>{t("Retry")}</button></p>}{success && <p role="status">{success}</p>}{!data && !error && <p>{t("Loading shop…")}</p>}<ul className={styles.grid}>{products.filter(p => category === "All" || p.category === category).map(p => <li key={p.id}><button className={styles.card} aria-pressed={selected === p.definitionId} aria-label={`${t(p.name)} ₳${p.price}`} onClick={() => setSelected(p.definitionId)}><img src={p.image} alt=""/><span>{t(p.name)}</span><strong>₳{p.price}</strong><b aria-hidden="true">✓</b></button></li>)}</ul></div><footer className={styles.footer}><span>{choice ? t(choice.name) : t("Select an item")}</span><button className={styles.primary} disabled={!choice || busy} onClick={() => void preview()}>{choice ? `${t("Buy for")} ₳${choice.price}` : t("Buy")}</button></footer></>}
 </div></dialog>, document.body);

}
