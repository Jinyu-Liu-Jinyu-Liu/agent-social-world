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

  return <section className="hy-frame hy-window overflow-hidden" aria-labelledby="hybrid-demo-title">
    <div className="hy-titlebar flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <h2 className="hy-pixel text-xl font-bold sm:text-2xl" id="hybrid-demo-title">Hybrid homecoming note</h2>
      <span className="hy-pixel bg-[rgba(0,0,0,0.25)] px-2 py-1 text-xs tracking-wider text-[var(--hy-gold)]">PREFER_ON_DEVICE</span>
    </div>

    <div className="p-5 sm:p-7">
      {!configuration.configured && <div className="mb-5 bg-amber-100 p-4 text-sm text-amber-950 shadow-[inset_0_0_0_3px_#d39b3a]" role="status">
        <p className="font-semibold">Firebase setup is required before the live call.</p>
        <p className="mt-1">Missing public configuration: {configuration.missing.join(", ")}. Follow <code>docs/BUILDHYBRIDAI.md</code>; never paste a debug token or secret into the repository.</p>
      </div>}

      <form className="space-y-4" onSubmit={submit}>
        <label className="hy-pixel block text-lg font-semibold text-[var(--hy-ink)]" htmlFor="activity-summary">Approved activity summary</label>
        <textarea className="hy-input min-h-36 w-full p-4 text-base leading-7" disabled={status === "running"} id="activity-summary" maxLength={600} minLength={10} onChange={event => setSummary(event.target.value)} required value={summary}/>
        <div className="flex flex-wrap items-center gap-4">
          <button className="hy-button hy-pixel px-6 py-3 text-lg font-semibold" disabled={!configuration.configured || status === "running"} type="submit">
            {status === "running" ? "Generating…" : "Generate with hybrid AI"}
          </button>
          <p className="text-sm text-[#6b5442]" aria-live="polite">
            {typeof progress === "number" && progress < 1 ? `On-device model download: ${Math.round(progress * 100)}%` : status === "running" ? "Trying on-device inference, with cloud fallback…" : "Single-turn text generation · English"}
          </p>
        </div>
      </form>

      {error && <p className="mt-5 bg-red-50 p-4 text-red-900 shadow-[inset_0_0_0_3px_#d77b7b]" role="alert">{error}</p>}
      {result && <article className="hy-frame hy-letter mt-7 p-5 sm:p-6" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="hy-pixel text-lg font-semibold text-[var(--hy-ink)]">Note brought home</h3>
          <span className="hy-stamp hy-pixel font-bold" data-source={result.source}>{result.source === "on-device" ? "On device" : result.source === "cloud" ? "Cloud fallback" : "Source unavailable"}</span>
        </div>
        <p className="mt-3 text-lg leading-8">{result.text}</p>
        <p className="hy-pixel mt-2 text-right text-[#7a5c45]">— your agent</p>
      </article>}
    </div>
  </section>;
}
