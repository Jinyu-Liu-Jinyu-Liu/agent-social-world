"use client";
import { useLanguage, UI as StaticUI } from "./language";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import "./ui-kit.css";

export function Card({ title, children, translateTitle = true }: { title: string; children: ReactNode; translateTitle?: boolean }) { const { t } = useLanguage(); return <section className="uk-card min-w-0 p-2 [overflow-wrap:anywhere] sm:p-3"><h2 className="mb-4 font-serif text-2xl font-semibold text-[#604331]">{translateTitle ? t(title) : title}</h2>{children}</section>; }
export function LoadingState() { return <div role="status" aria-label="Loading" className="uk-card space-y-3 p-4"><span className="sr-only">Loading…</span><div className="h-6 w-1/3 animate-pulse rounded bg-stone-200"/><div className="h-4 w-full animate-pulse rounded bg-stone-200"/><div className="h-4 w-2/3 animate-pulse rounded bg-stone-200"/></div>; }
export function State({ loading, error, retry }: { loading: boolean; error?: string; retry: () => void }) { if (loading) return <LoadingState/>; if (error) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800"><p>{error}</p><button type="button" className="mt-2 underline" onClick={retry}>Retry</button></div>; return null; }
export function EmptyState({ children, href, action }: { children: ReactNode; href: string; action: string }) { return <div className="space-y-2 text-[#725b49]"><p>{children}</p><Link className="font-semibold underline" href={href}>{action}</Link></div>; }
export function OfflineNotice() {
 const [offline, setOffline] = useState(false);
 useEffect(() => { const update = () => setOffline(!navigator.onLine); update(); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []);
 return offline ? <p role="status" className="mb-4 rounded-xl bg-amber-100 p-3 text-amber-900"><StaticUI>You are offline. Reconnect and retry to see the latest updates.</StaticUI></p> : null;
}
export const button = "uk-btn uk-btn-primary min-h-11 px-2 py-0.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80513b]";
export const input = "uk-field min-h-11 px-2 py-1";
