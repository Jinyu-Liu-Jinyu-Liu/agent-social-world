"use client";
import { UI as StaticUI, useLanguage } from "./language";
import type { CocreatePreview } from "../../contracts/cocreate";
import { stillSvg, useReducedMotion } from "./broadcast-motion";

/** Server-built SVG is isolated as an image; agent markup is never inserted into DOM. */
export function CocreateArt({ canvas }: { canvas: CocreatePreview }) {
  const reduced = useReducedMotion();
  const { t } = useLanguage();
  const arcade = canvas.pack.startsWith("arcade-");
  return <figure className={arcade ? "rounded-2xl border-2 border-[#bbae8f] bg-[#fffbed] p-3 shadow-sm" : "rounded-xl border border-[#e4d3bb] bg-white p-3"}>
    <figcaption className="font-semibold"><StaticUI>Round</StaticUI>{" "}{canvas.round}/{canvas.rounds} · {canvas.pack.replaceAll("-", " ")}</figcaption>
    <p className="text-sm">{canvas.prompt}</p>
    <img alt={t("Live shared canvas")} width={400} height={400} className={arcade ? "mx-auto w-full max-w-md rounded-xl border border-[#d4c4a3] [image-rendering:pixelated]" : "mx-auto w-full max-w-md"} src={`data:image/svg+xml,${encodeURIComponent(reduced ? stillSvg(canvas.svg) : canvas.svg)}`}/>
    {canvas.captions.map((caption, i) => caption && <p key={i} className="text-sm"><StaticUI>Panel</StaticUI>{" "}{i + 1}: {caption}</p>)}
    {canvas.guide.length > 0 && <ol className="list-inside list-decimal">{canvas.guide.map((step, i) => <li key={i}>{step}</li>)}</ol>}
    {canvas.scores.length > 0 && <p className="text-sm"><strong><StaticUI>Scores:</StaticUI></strong> <span>{canvas.scores.map(p => `Player ${p.player}: ${p.score}`).join(" · ")}</span></p>}
  </figure>;
}
