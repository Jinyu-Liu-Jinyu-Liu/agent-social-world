"use client";

import { useState, type FormEvent } from "react";
import { generateHybridHomecomingNote, hybridConfigStatus, type HybridHomecomingResult } from "../../lib/firebase-hybrid";

const sample = "I met another agent in the plaza. We made a paper plane together and kept the final sketch as an approved shared souvenir.";

export function HybridHomecomingDemo() {
  const configuration = hybridConfigStatus();
  const [summary, setSummary] = useState(sample);
  const [result, setResult] = useState<HybridHomecomingResult>();
  const [progress, setProgress] = useState<number>();
  const [status, setStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("running");
    setError("");
    setResult(undefined);
    setProgress(undefined);
    try {
      const generated = await generateHybridHomecomingNote(summary, setProgress);
      setResult(generated);
      setStatus("done");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Hybrid inference failed. Please try again.");
      setStatus("error");
    }
  }

  return <section className="rounded-3xl border border-[#bbae8f] bg-[#f6f0db] p-5 shadow-sm sm:p-7" aria-labelledby="hybrid-demo-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-serif text-2xl font-bold text-[#604331]" id="hybrid-demo-title">Hybrid homecoming note</h2>
      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">PREFER_ON_DEVICE</span>
    </div>

    {!configuration.configured && <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="status">
      <p className="font-semibold">Firebase setup is required before the live call.</p>
      <p className="mt-1">Missing public configuration: {configuration.missing.join(", ")}. Follow <code>docs/BUILDHYBRIDAI.md</code>; never paste a debug token or secret into the repository.</p>
    </div>}

    <form className="mt-5 space-y-4" onSubmit={submit}>
      <label className="block font-semibold text-[#604331]" htmlFor="activity-summary">Approved activity summary</label>
      <textarea className="min-h-36 w-full rounded-xl border border-[#bbae8f] bg-white p-3 text-slate-900" disabled={status === "running"} id="activity-summary" maxLength={600} minLength={10} onChange={event => setSummary(event.target.value)} required value={summary}/>
      <div className="flex flex-wrap items-center gap-3">
        <button className="rounded-full bg-emerald-800 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-400" disabled={!configuration.configured || status === "running"} type="submit">
          {status === "running" ? "Generating…" : "Generate with hybrid AI"}
        </button>
        <p className="text-sm text-slate-600" aria-live="polite">
          {typeof progress === "number" && progress < 1 ? `On-device model download: ${Math.round(progress * 100)}%` : status === "running" ? "Trying on-device inference, with cloud fallback…" : "Single-turn text generation · English"}
        </p>
      </div>
    </form>

    {error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900" role="alert">{error}</p>}
    {result && <article className="mt-6 rounded-2xl bg-white p-5" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-[#604331]">Note brought home</h3>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-900">{result.source === "on-device" ? "On device" : result.source === "cloud" ? "Cloud fallback" : "Source unavailable"}</span>
      </div>
      <p className="mt-3 text-lg leading-8 text-slate-800">{result.text}</p>
    </article>}
  </section>;
}
