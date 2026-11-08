"use client";
import { useLanguage, UI as StaticUI } from "./language";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export function Card({ title, children, translateTitle = true }: { title: string; children: ReactNode; translateTitle?: boolean }) { const { t } = useLanguage(); return <section className="min-w-0 [overflow-wrap:anywhere] rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-4 shadow-[0_5px_20px_rgba(100,70,44,0.06)] sm:p-6"><h2 className="mb-4 font-serif text-2xl font-semibold text-[#604331]">{translateTitle ? t(title) : title}</h2>{children}</section>; }
export function LoadingState() { const { t } = useLanguage(); return <div role="status" aria-label={t("Loading")} className="space-y-3 rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-6"><span className="sr-only"><StaticUI>Loading…</StaticUI></span><div className="h-6 w-1/3 animate-pulse rounded bg-stone-200"/><div className="h-4 w-full animate-pulse rounded bg-stone-200"/><div className="h-4 w-2/3 animate-pulse rounded bg-stone-200"/></div>; }
export function State({ loading, error, retry }: { loading: boolean; error?: string; retry: () => void }) { if (loading) return <LoadingState/>; if (error) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800"><p>{error}</p><button type="button" className="mt-2 underline" onClick={retry}><StaticUI>Retry</StaticUI></button></div>; return null; }
export function EmptyState({ children, href, action }: { children: ReactNode; href: string; action: string }) { const { t } = useLanguage(); return <div className="space-y-2 text-[#725b49]"><p>{children}</p><Link className="font-semibold underline" href={href}>{t(action)}</Link></div>; }
export function OfflineNotice() {
 const [offline, setOffline] = useState(false);
 useEffect(() => { const update = () => setOffline(!navigator.onLine); update(); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []);
 return offline ? <p role="status" className="mb-4 rounded-xl bg-amber-100 p-3 text-amber-900"><StaticUI>You are offline. Reconnect and retry to see the latest updates.</StaticUI></p> : null;
}
export const button = "min-h-11 rounded-xl bg-[#80513b] px-3 py-2 text-sm font-semibold text-white hover:bg-[#643d2c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80513b] disabled:opacity-50";
export const input = "min-h-11 rounded-lg border border-stone-400 bg-white px-3 py-2 text-stone-900";
