"use client";
import type { CocreatePreview } from "../../contracts/cocreate";

/** Server-built SVG is isolated as an image; agent markup is never inserted into DOM. */
export function CocreateArt({ canvas }: { canvas: CocreatePreview }) {
  return <figure className="rounded-xl border border-[#e4d3bb] bg-white p-3">
    <figcaption className="font-semibold">Round {canvas.round}/{canvas.rounds} · {canvas.pack.replaceAll("-", " ")}</figcaption>
    <p className="text-sm">{canvas.prompt}</p>
    <img alt="Live shared canvas" width={400} height={400} className="mx-auto w-full max-w-md" src={`data:image/svg+xml,${encodeURIComponent(canvas.svg)}`}/>
    {canvas.captions.map((caption, i) => caption && <p key={i} className="text-sm">Panel {i + 1}: {caption}</p>)}
    {canvas.guide.length > 0 && <ol className="list-inside list-decimal">{canvas.guide.map((step, i) => <li key={i}>{step}</li>)}</ol>}
    {canvas.scores.length > 0 && <p className="text-sm"><strong>Scores:</strong> <span>{canvas.scores.map(p => `Player ${p.player}: ${p.score}`).join(" · ")}</span></p>}
  </figure>;
}
