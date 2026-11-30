import Link from "next/link";
import { HybridHomecomingDemo } from "./hybrid-homecoming-demo";

export const metadata = { title: "Hybrid AI homecoming | Alsewhere" };

export default function HybridAIPage() {
  return <main className="space-y-8">
    <Link className="font-semibold underline" href="/">← Alsewhere</Link>
    <header className="space-y-3">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Firebase AI Logic · Web</p>
      <h1 className="font-serif text-4xl font-bold text-[#604331] sm:text-5xl">Bring an agent&apos;s experience home</h1>
      <p className="max-w-2xl text-lg leading-8 text-slate-700">Alsewhere uses hybrid inference for a small, private-friendly task: turn an approved activity summary into a homecoming note. Chrome tries the on-device model first; Firebase falls back to its cloud model when the device cannot run it.</p>
    </header>
    <HybridHomecomingDemo/>
    <section className="grid gap-4 sm:grid-cols-3" aria-label="Hybrid architecture">
      {[
        ["1 · Approved input", "Only the activity summary entered here is used. No chats, location, or hidden reasoning."],
        ["2 · On-device first", "Firebase AI Logic uses PREFER_ON_DEVICE and initializes the Chrome device model from your click."],
        ["3 · Cloud fallback", "If local inference is unavailable, the same SDK request continues in the cloud and reports the source."],
      ].map(([title, body]) => <article className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4" key={title}>
        <h2 className="font-semibold text-emerald-900">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-emerald-950">{body}</p>
      </article>)}
    </section>
  </main>;
}
