"use client";
import { useEffect, useState } from "react";
import type { Collectible, Letter } from "../../contracts";
import { useLanguage } from "./language";

/** Pixel art for the letter moment, drawn in Penny's style (public/assets/home-art/letter). */
export const LETTER_ART = "/assets/home-art/letter/";
export type LetterPhase = "writing" | "flying" | "arrived" | "opening" | "open";
/** Milliseconds per animated phase; the CSS below plays its frames inside the same windows. */
export const LETTER_TIMING = { writing: 1800, flying: 1600, opening: 560 } as const;
export type LetterPicture = { src: string; alt: string; kind: "souvenir" | "card" };

type OwnerProps = {
 viewer: "owner";
 letter: { id: string; from: string; text: string };
 picture: LetterPicture;
 kept?: boolean;
 keepBusy?: boolean;
 error?: string;
 onOpen?: () => void;
 onKeep?: () => void;
 onRetry?: () => void;
 onClose?: () => void;
 reducedMotion?: boolean;
 className?: string;
};
// A spectator sees the animation only. The type has no text field, so private words never reach their DOM.
type SpectatorProps = { viewer: "spectator"; from: string; ownerName: string; reducedMotion?: boolean; className?: string };
export type LetterArrivalProps = OwnerProps | SpectatorProps;

const kindRank: Record<Collectible["kind"], number> = { souvenir: 0, postcard: 1, badge: 2 };
/** The souvenir that shares a source event with the letter, else the drawn keepsake card. */
export function letterPicture(letter: Pick<Letter, "eventIds" | "sourceRefs">, collectibles: readonly Pick<Collectible, "kind" | "title" | "art" | "eventIds">[]): LetterPicture {
 const refs = new Set<string>([...(letter.sourceRefs ?? []), ...(letter.eventIds ?? [])]);
 const match = collectibles.filter(item => item.art.kind === "svg" && item.eventIds.some(id => refs.has(id))).sort((a, b) => kindRank[a.kind] - kindRank[b.kind])[0];
 // Collectible SVG is untrusted; an <img> data URI never runs its scripts.
 if (match?.art.kind === "svg") return { kind: "souvenir", alt: match.title, src: `data:image/svg+xml,${encodeURIComponent(match.art.svg)}` };
 return { kind: "card", alt: "Keepsake card", src: `${LETTER_ART}keepsake-card.png` };
}

function useReducedMotion(override?: boolean) {
 const [system, setSystem] = useState(false);
 useEffect(() => {
  if (override !== undefined || typeof window.matchMedia !== "function") return;
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  const update = () => setSystem(query.matches);
  update(); query.addEventListener?.("change", update);
  return () => query.removeEventListener?.("change", update);
 }, [override]);
 return override ?? system;
}

const next: Partial<Record<LetterPhase, LetterPhase>> = { writing: "flying", flying: "arrived", opening: "open" };

export function LetterArrival(props: LetterArrivalProps) {
 const { language } = useLanguage(); const zh = language === "zh";
 const reduced = useReducedMotion(props.reducedMotion);
 const [phase, setPhase] = useState<LetterPhase>(props.reducedMotion ? "arrived" : "writing");
 useEffect(() => {
  const following = next[phase];
  if (!following) return;
  const timer = setTimeout(() => setPhase(following), reduced ? 0 : LETTER_TIMING[phase as keyof typeof LETTER_TIMING]);
  return () => clearTimeout(timer);
 }, [phase, reduced]);
 const owner = props.viewer === "owner" ? props : null;
 const from = owner ? owner.letter.from : (props as SpectatorProps).from;
 const status = phase === "writing" ? (owner ? (zh ? `${from} 正在给你写信。` : `${from} is writing you a letter.`) : (zh ? `${from} 正在写信。` : `${from} is writing a letter.`))
  : phase === "flying" ? (zh ? "信在路上了。" : "The letter is on its way.")
  : phase === "arrived" ? (owner ? (zh ? `${from} 的信到了。` : `A letter from ${from} arrived.`) : (zh ? `${(props as SpectatorProps).ownerName} 收到了 ${from} 的信。` : `${(props as SpectatorProps).ownerName} received a letter from ${from}.`))
  : (zh ? "信已拆开。" : "Letter opened.");
 const open = () => { setPhase(reduced ? "open" : "opening"); owner?.onOpen?.(); };
 return <section className={`lh${props.className ? ` ${props.className}` : ""}`} data-phase={phase} data-reduced={reduced ? "" : undefined} aria-label={zh ? `${from} 的来信` : `Letter from ${from}`}>
  <style>{css}</style>
  <div className="lh-stage" aria-hidden="true">
   <span className="lh-sprite lh-desk"/>
   <span className="lh-sprite lh-window"/>
   {phase === "flying" && <span className="lh-flight"><span className="lh-sprite lh-env"/></span>}
   {phase === "arrived" && <span className="lh-hover"><span className="lh-sprite lh-env"/></span>}
  </div>
  <p role="status" className="lh-sr">{status}</p>
  {phase === "arrived" && (owner
   ? <button type="button" className="lh-chip" onClick={open}><span aria-hidden="true" className="lh-sprite lh-chip-icon"/><span className="lh-chip-text">{zh ? `${from} 的来信` : `Letter from ${from}`}</span><b>{zh ? "拆开" : "Open"}</b></button>
   : <p className="lh-chip lh-chip-note">{zh ? `${(props as SpectatorProps).ownerName} 收到一封信，只有主人能读。` : `A letter arrived for ${(props as SpectatorProps).ownerName}. Only they can read it.`}</p>)}
  {owner && (phase === "opening" || phase === "open") && <div className="lh-reveal">
   <span aria-hidden="true" className="lh-sprite lh-open"/>
   {phase === "open" && <article className="lh-letter" aria-label={zh ? "信的内容" : "Letter text"}>
    <p className="lh-from">{zh ? `来自 ${from}` : `From ${from}`}</p>
    <p className="lh-text">{owner.letter.text}</p>
    <figure className="lh-photo" data-kind={owner.picture.kind}>
     <img src={owner.picture.src} alt={owner.picture.kind === "card" && zh ? "纪念卡片" : owner.picture.alt}/>
     <span key={owner.kept ? "kept" : "open"} aria-hidden="true" className="lh-shine"/>
     <span aria-hidden="true" className="lh-sprite lh-twinkle lh-twinkle-a"/><span aria-hidden="true" className="lh-sprite lh-twinkle lh-twinkle-b"/>
    </figure>
    <button type="button" className="lh-keep" aria-pressed={!!owner.kept} disabled={!!owner.kept || owner.keepBusy || !owner.onKeep} onClick={owner.onKeep}>{owner.kept ? (zh ? "已收藏" : "Kept") : (zh ? "收藏" : "Keep")}</button>
   </article>}
  </div>}
  {owner?.error && <p role="alert" className="lh-error">{owner.error} {owner.onRetry && <button type="button" onClick={owner.onRetry}>{zh ? "重试" : "Retry"}</button>}</p>}
  {owner?.onClose && <button type="button" className="lh-close" onClick={owner.onClose} aria-label={zh ? "收起来信" : "Close letter"}>✕</button>}
 </section>;
}

const A = LETTER_ART;
// Frames are horizontal strips; steps(n, jump-none) lands exactly on each of the n frames.
const css = `
.lh{position:relative;box-sizing:border-box;width:min(26rem,100%);color:#5a4030;font:500 14px/1.55 ui-rounded,'PingFang SC','Helvetica Neue',sans-serif;border:12px solid transparent;border-image:url(${A}paper-frame.png) 12 round;background:url(${A}paper.png) 0 0/128px 128px;background-clip:padding-box;image-rendering:pixelated}
.lh.lh-dock{position:absolute;z-index:180;top:4.5rem;left:50%;transform:translateX(-50%);width:min(26rem,calc(100% - 1.5rem));max-height:calc(100% - 8rem);overflow:auto}
.lh-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.lh-sprite{display:block;background-repeat:no-repeat;background-size:calc(var(--n,1) * 100%) 100%;image-rendering:pixelated}
.lh-stage{position:relative;overflow:hidden;aspect-ratio:128/56;border:3px solid #4b2e25;background:url(${A}sky.png) 0 0/100% 100% no-repeat}
.lh-desk{position:absolute;left:3%;bottom:5%;width:37.5%;aspect-ratio:48/40;--n:3;background-image:url(${A}desk.png);animation:lh-frames .9s steps(3,jump-none) infinite}
.lh-window{position:absolute;right:4%;bottom:0;width:31.25%;aspect-ratio:40/52;--n:2;background-image:url(${A}window.png)}
.lh:is([data-phase=arrived],[data-phase=opening],[data-phase=open]) .lh-window{background-position-x:100%}
.lh-flight,.lh-hover{position:absolute;width:36%;aspect-ratio:46/32}
.lh-flight{animation:lh-flight ${LETTER_TIMING.flying}ms steps(24) both}
.lh-hover{left:58%;top:12%;animation:lh-bob 1.2s steps(2,jump-none) infinite}
.lh-env{position:absolute;inset:0;--n:6;background-image:url(${A}envelope-fly.png);animation:lh-frames .6s steps(6,jump-none) infinite}
.lh-hover .lh-env{animation-duration:1.2s}
.lh-chip{position:relative;z-index:2;display:flex;align-items:center;gap:6px;width:fit-content;max-width:100%;min-height:44px;box-sizing:border-box;margin:-22px auto 0;padding:0 4px;border:12px solid transparent;border-image:url(${A}chip.png) 12 fill / 12px stretch;color:#5a4030;font:inherit;font-weight:700;cursor:pointer;animation:lh-pop .36s steps(3) both}
.lh-chip-note{cursor:default;font-weight:600;font-size:13px;line-height:1.35;text-align:center}
.lh-chip-icon{flex:none;width:28px;aspect-ratio:14/12;--n:2;background-image:url(${A}chip-icon.png);animation:lh-frames .8s steps(2,jump-none) infinite}
.lh-chip-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lh-chip b{flex:none;color:#9e3b3b}
.lh-chip:focus-visible,.lh-keep:focus-visible,.lh-close:focus-visible{outline:3px solid #9e3b3b;outline-offset:2px}
.lh-reveal{display:grid;justify-items:center;margin-top:10px}
.lh-open{width:min(120px,40%);aspect-ratio:40/44;--n:4;background-image:url(${A}envelope-open.png);background-position-x:100%;animation:lh-frames ${LETTER_TIMING.opening}ms steps(4,jump-none) both}
.lh[data-phase=open] .lh-open{width:min(84px,28%);animation:none;margin-bottom:-14px}
.lh-letter{position:relative;overflow:hidden;width:100%;box-sizing:border-box;padding:6px 4px 4px;animation:lh-unfold .6s steps(6) both}
.lh-from{margin:0 0 4px;font-family:Georgia,'Songti SC',serif;font-weight:700;color:#7a2e2e}
.lh-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;max-height:min(16rem,38vh);overflow:auto}
.lh-photo{position:relative;width:min(220px,82%);box-sizing:border-box;margin:12px auto 4px;border:27px solid transparent;border-image:url(${A}photo-frame.png) 27 fill / 27px stretch}
.lh-photo img{display:block;width:100%;height:auto;max-height:180px;object-fit:contain}
.lh-photo[data-kind=card] img{image-rendering:pixelated}
.lh-twinkle{position:absolute;width:27px;aspect-ratio:1;--n:4;background-image:url(${A}sparkle.png);animation:lh-frames .8s steps(4,jump-none) infinite}
.lh-twinkle-a{top:-30px;right:-30px}.lh-twinkle-b{bottom:-30px;left:-30px;animation-delay:.4s}
.lh-shine{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}
.lh-shine::before{content:"";position:absolute;top:-12%;bottom:-12%;left:-80%;width:66%;background:url(${A}shine.png) 0 0/100% 100% no-repeat;image-rendering:pixelated;animation:lh-shine 1.2s steps(12) .45s both}
.lh-keep{display:block;min-height:44px;box-sizing:border-box;margin:10px auto 0;padding:0 10px;border:12px solid transparent;border-image:url(${A}button.png) 12 fill / 12px stretch;color:#fff8e6;font:inherit;font-weight:800;letter-spacing:.08em;cursor:pointer}
.lh-keep[aria-pressed=true]{border-image-source:url(${A}button-kept.png);cursor:default}
.lh-keep:disabled:not([aria-pressed=true]){opacity:.7}
.lh-error{margin:8px 0 0;color:#7a2e2e}
.lh-close{position:absolute;z-index:3;top:0;right:0;min-width:44px;min-height:44px;border:12px solid transparent;border-image:url(${A}chip.png) 12 fill / 12px stretch;padding:0;color:#5a4030;font-weight:700;font-size:14px;line-height:1;cursor:pointer}
@keyframes lh-frames{from{background-position-x:0%}to{background-position-x:100%}}
@keyframes lh-flight{0%{left:4%;top:22%;transform:scale(.45);opacity:0}10%{opacity:1}50%{left:30%;top:-8%;transform:scale(1)}100%{left:58%;top:12%;transform:scale(1)}}
@keyframes lh-bob{from{transform:translateY(0)}to{transform:translateY(-4%)}}
@keyframes lh-pop{0%{transform:scale(.5);opacity:0}50%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
@keyframes lh-unfold{from{clip-path:inset(0 0 100% 0);transform:translateY(-18px)}to{clip-path:inset(0);transform:none}}
@keyframes lh-shine{to{left:130%}}
@keyframes lh-fade{from{opacity:0}to{opacity:1}}
.lh[data-reduced] :is(.lh-sprite,.lh-flight,.lh-hover){animation:none}
.lh[data-reduced] .lh-open{display:none}
.lh[data-reduced] .lh-shine{display:none}
.lh[data-reduced] :is(.lh-letter,.lh-chip,.lh-reveal){animation:lh-fade .4s ease both}
@media(prefers-reduced-motion:reduce){.lh :is(.lh-sprite,.lh-flight,.lh-hover){animation:none}.lh .lh-shine{display:none}.lh :is(.lh-letter,.lh-chip){animation:lh-fade .4s ease both}}
`;
