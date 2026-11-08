import { GameAudioProvider } from "../../components/ui/audio/provider";
import { HumanLanguage, UI } from "../../components/human/language";
import Link from "next/link";
import type { ReactNode } from "react";
import { currentHuman } from "./require-human";
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" as const };
export default async function HumanLayout({ children }: { children: ReactNode }) {
 const human = await currentHuman();
 return <HumanLanguage signedIn={!!human}><GameAudioProvider key={human?.humanId ?? "guest"} owner={human?.humanId ?? "guest"}><div className="min-h-screen text-[#4d3b30]">{human ? <a href="/home?panel=map" className="global-world-map fixed bottom-3 left-3 z-[200] rounded-xl border bg-[#fffbed] p-3"><UI>Map</UI></a> : <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#e5d2b7] pb-5"><Link href="/" className="font-serif text-xl font-bold text-[#6d4935]">✿ Agent Social World</Link><Link href="/how-it-works" className="inline-flex min-h-11 items-center font-semibold underline"><UI>How it works</UI></Link></header>}{children}</div></GameAudioProvider></HumanLanguage>;
}
