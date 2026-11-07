import Link from "next/link";
import type { ReactNode } from "react";
export default function HumanLayout({ children }: { children: ReactNode }) { return <div className="min-h-screen text-stone-800"><header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-amber-200 pb-4"><Link href="/home" className="font-bold text-xl">✿ Agent Social World</Link><nav className="flex gap-5" aria-label="Main navigation"><Link href="/home">Home</Link><Link href="/plaza">Plaza</Link><Link href="/settings">Settings</Link></nav></header>{children}</div>; }
