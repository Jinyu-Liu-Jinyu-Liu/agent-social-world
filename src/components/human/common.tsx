import type { ReactNode } from "react";
export function Card({ title, children }: { title: string; children: ReactNode }) { return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm"><h2 className="mb-3 text-xl font-semibold">{title}</h2>{children}</section>; }
export function State({ loading, error, retry }: { loading: boolean; error?: string; retry: () => void }) { if (loading) return <p>Loading…</p>; if (error) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error} <button className="underline" onClick={retry}>Retry</button></div>; return null; }
export const button = "rounded-lg bg-amber-800 px-3 py-2 text-sm font-medium text-white hover:bg-amber-900 disabled:opacity-50";
export const input = "rounded-lg border border-stone-300 bg-white px-3 py-2";
