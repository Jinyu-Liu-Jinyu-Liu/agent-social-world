"use client";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { placeHomeThought, type ThoughtPlacement, type ThoughtRect } from "./home-thought-layout";
import type { HumanHome } from "../../contracts";
import { useLanguage } from "./language";
import { KitIcon } from "./ui-kit";

// HumanHome is an owner-only projection. There is currently no public record
// projection for Home visitors, so never derive their thoughts from this data.
export type Thought = { kind: "journal" | "letter" | "collectible" | "card" | "memory"; id: string; line: string; image?: string };
export function selectHomeThoughts(home: HumanHome, agentId: string, audience: "owner" | "visitor" | "spectator"): Thought[] {
 if (audience !== "owner" || !home.agents.some(entry => entry.agent.id === agentId)) return [];
 const journal: Thought[] = home.agents.length === 1 ? (home.journal ?? []).map(card => ({ kind: "journal", id: card.id, line: card.title })) : [];
 const letters: Thought[] = home.letters.filter(letter => letter.toAgentId === agentId && letter.factKind !== "fiction" && !letter.factKinds?.includes("fiction")).map(letter => ({ kind: "letter", id: letter.id, line: letter.text }));
 const collectibles: Thought[] = home.collectibles.filter(item => item.holders.includes(agentId)).map(item => ({ kind: "collectible", id: item.id, line: item.title, ...(item.art.kind === "svg" ? { image: `data:image/svg+xml,${encodeURIComponent(item.art.svg)}` } : {}) }));
 const cards: Thought[] = (home.soloCards ?? []).filter(card => card.agentId === agentId).map(card => ({ kind: "card", id: `${card.activity}:${card.id}`, line: card.name }));
 const memories: Thought[] = home.memories.filter(memory => memory.agentId === agentId && memory.factKind !== "fiction").map(memory => ({ kind: "memory", id: memory.id, line: memory.text }));
 return [...journal, ...collectibles, ...letters, ...cards, ...memories].filter(thought => thought.line.trim().length > 0);
}
export const thoughtDelay = (random: number) => 20_000 + Math.floor(Math.max(0, Math.min(1, random)) * 20_000);
function PixelIcon({ kind }: { kind: Thought["kind"] }) {
 const shapes = {
  journal: <><path fill="#b9c6a4" d="M2 3h5v10H2zM9 3h5v10H9z"/><path fill="#6d513f" d="M1 2h6v1H2v9h5v2H1zm8 0h6v12H9v-2h5V3H9zM7 3h2v10H7z"/><path fill="#8d7660" d="M3 5h3v1H3zm7 0h3v1h-3zM3 8h3v1H3zm7 0h3v1h-3z"/></>,
  letter: <><path fill="#f7e6c5" d="M2 4h12v8H2z"/><path fill="#6d513f" d="M1 3h14v10H1zm1 1v1l6 4 6-4V4l-6 4zM2 6v6h12V6l-6 4z"/></>,
  collectible: <><path fill="#d8ad60" d="M7 1h2v4h2v2h4v2h-4v2H9v4H7v-4H5V9H1V7h4V5h2z"/><path fill="#6d513f" d="M7 0h2v1H7zM7 15h2v1H7zM0 7h1v2H0zm15 0h1v2h-1z"/></>,
  card: <><path fill="#e7d5b5" d="M3 1h10v14H3z"/><path fill="#6d513f" d="M2 0h12v16H2zm1 1v14h10V1z"/><path fill="#91a9a4" d="M5 4h6v4H5z"/><path fill="#a78b6e" d="M5 10h6v1H5zm0 2h4v1H5z"/></>,
 };
 return <svg aria-hidden="true" viewBox="0 0 16 16" width="32" height="32" shapeRendering="crispEdges">{shapes[kind === "memory" ? "collectible" : kind]}</svg>;
}
// Pixel art drawn in Penny's style (public/assets/home-art/thought), shown at 2x on a crisp grid.
const T = "/assets/home-art/thought/";
const bubbleCss = `
.home-thought-layer{position:absolute;inset:0;z-index:140;pointer-events:none}
.home-thought-bubble,.home-thought-pop{width:min(208px,calc(100vw - 86px));height:64px}
.home-thought-bubble{position:absolute;pointer-events:auto;isolation:isolate;box-sizing:border-box;padding:10px 16px 10px 12px;border:0;background:none;color:#574333;box-shadow:none;animation:thought-pop 7s steps(1,end) both}
.home-thought-bubble::before{content:"";position:absolute;inset:0;z-index:-1;box-sizing:border-box;border:16px solid transparent;border-image:url(${T}cloud.png) 16 fill / 16px round;background:linear-gradient(#fff8e6,#fff8e6) 50% 50%/calc(100% - 16px) calc(100% - 16px) no-repeat border-box;image-rendering:pixelated}
.home-thought-bubble:focus-visible{outline:3px solid #9e3b3b;outline-offset:2px}
.home-thought-inner{height:100%;display:flex;align-items:center;gap:6px}
.home-thought-thumb{width:44px;height:44px;flex:none;box-sizing:border-box;display:grid;place-items:center;padding:6px;background:url(${T}thumb.png) 0 0/44px 44px no-repeat;image-rendering:pixelated}
.home-thought-thumb img{width:32px;height:32px;object-fit:contain!important;image-rendering:pixelated}
.home-thought-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 12px/1.25 ui-rounded,'PingFang SC','Helvetica Neue',sans-serif;letter-spacing:.01em}
.home-thought-puff{position:absolute;pointer-events:none;background:url(${T}puff-s.png) 0 0/100% 100% no-repeat;image-rendering:pixelated;animation:thought-puff 7s steps(1,end) both}
.home-thought-puff[data-puff="0"]{background-image:url(${T}puff-l.png);animation-name:thought-puff-large}.home-thought-puff[data-puff="1"]{background-image:url(${T}puff-m.png);animation-name:thought-puff-medium}
.home-thought-pop{position:absolute;pointer-events:none;display:grid;place-items:center}
.home-thought-pop>span{width:56px;height:36px;background:url(${T}pop.png) 0 0/300% 100% no-repeat;image-rendering:pixelated;animation:thought-pop-frames 7s steps(1,end) both}
@keyframes thought-pop{0%,10.9%{opacity:0}11%,91%{opacity:1}94%{opacity:.7}97%{opacity:.35}100%{opacity:0}}
@keyframes thought-pop-frames{0%,5.9%{opacity:0;background-position:0 0}6%{opacity:1;background-position:0 0}7.7%{background-position:50% 0}9.4%,10.9%{opacity:1;background-position:100% 0}11%,100%{opacity:0;background-position:100% 0}}
@keyframes thought-puff{0%{opacity:0}2%,91%{opacity:1}94%{opacity:.7}97%{opacity:.35}100%{opacity:0}}
@keyframes thought-puff-medium{0%,2%{opacity:0}4%,91%{opacity:1}94%{opacity:.7}97%{opacity:.35}100%{opacity:0}}
@keyframes thought-puff-large{0%,4%{opacity:0}6%,91%{opacity:1}94%{opacity:.7}97%{opacity:.35}100%{opacity:0}}
@media(prefers-reduced-motion: reduce){.home-thought-bubble,.home-thought-puff{animation:none}.home-thought-pop{display:none}.home-thought-image{display:none}.home-thought-image-fallback{display:grid!important}}
`;
export function HomeThoughtBubble({ home, agentId, enabled, onOpen, onVisibility, anchorRef }: { home: HumanHome; agentId: string; enabled: boolean; onOpen: (thought: Thought) => void; onVisibility: (visible: boolean) => void; anchorRef?: RefObject<HTMLDivElement | null> }) {
 const { language } = useLanguage();
 const serialized = JSON.stringify(selectHomeThoughts(home, agentId, "owner"));
 const thoughts = useMemo(() => JSON.parse(serialized) as Thought[], [serialized]);
 const [thought, setThought] = useState<Thought | null>(null);
 const [scene, setScene] = useState<HTMLElement | null>(null);
 const [placement, setPlacement] = useState<ThoughtPlacement | null>(null);
 const panel = useRef<HTMLButtonElement>(null);
 useEffect(() => { setScene(anchorRef?.current?.closest<HTMLElement>("#cottage-scene") ?? null); }, [anchorRef]);
 useEffect(() => {
  if (!enabled || !thoughts.length) return;
  let timer: ReturnType<typeof setTimeout>; let index = Math.floor(Math.random() * thoughts.length);
  const schedule = () => { timer = setTimeout(() => {
   if (document.hidden) { schedule(); return; }
   setThought(thoughts[index % thoughts.length]); index++;
   timer = setTimeout(() => { setThought(null); schedule(); }, 7000);
  }, thoughtDelay(Math.random())); };
  schedule();
  return () => { clearTimeout(timer); setThought(null); };
 }, [enabled, thoughts]);
 const current = thought && thoughts.find(item => item.kind === thought.kind && item.id === thought.id && item.line === thought.line && item.image === thought.image);
 useEffect(() => {
  if (!scene || !current || !enabled) return;
  let handle = 0;
  const update = () => {
   const actor = anchorRef?.current, button = panel.current;
   if (actor && button) {
    const origin = scene.getBoundingClientRect();
    const rect = (element: Element): ThoughtRect => { const r = element.getBoundingClientRect(); return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top }; };
    const tag = actor.querySelector("[data-thought-name]");
    const obstacles = Array.from(scene.querySelectorAll("[data-agent-id], [data-thought-name], .home-thought-bubble, .home-thought-puff"))
     .filter(element => element.closest("[data-thought-owner]")?.getAttribute("data-thought-owner") !== agentId && getComputedStyle(element).visibility !== "hidden")
     .map(rect);
    const area = { left: 0, top: 0, right: origin.width, bottom: origin.height };
    const next = tag ? placeHomeThought(area, rect(actor), rect(tag), button.offsetWidth, button.offsetHeight, obstacles) : null;
    setPlacement(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
   }
   handle = requestAnimationFrame(update);
  };
  update(); return () => cancelAnimationFrame(handle);
 }, [scene, current, enabled, anchorRef, agentId]);
 useEffect(() => { onVisibility(!!current && enabled && (!scene || !!placement)); return () => onVisibility(false); }, [current, enabled, scene, placement, onVisibility]);
 if (!enabled || !thought || !current) return null;
 const line = thought.line.replace(/\s+/g, " ").trim();
 const placed = !scene || !!placement;
 const content = <div data-thought-owner={agentId} className="home-thought-layer" style={scene ? undefined : { position: "absolute", inset: "auto", bottom: "calc(100% + 30px)", left: "50%" }}>
  <style>{bubbleCss}</style>
  {scene && placement?.puffs.map((puff, index) => <span key={index} data-puff={index} aria-hidden="true" className="home-thought-puff" style={{ left: puff.left, top: puff.top, width: puff.size, height: puff.size }}/>) }
  <span aria-hidden="true" className="home-thought-pop" style={{ left: placement?.left ?? 0, top: placement?.top ?? 0, visibility: placed ? "visible" : "hidden" }}><span/></span>
  <button ref={panel} type="button" onClick={() => { setThought(null); onOpen(thought); }} aria-label={language === "zh" ? `打开回忆：${line}` : `Open thought: ${line}`} className="home-thought-bubble" style={{ left: placement?.left ?? 0, top: placement?.top ?? 0, visibility: placed ? "visible" : "hidden" }}>
   <span className="home-thought-inner"><span aria-hidden="true" className="home-thought-thumb">{thought.image ? <><img src={thought.image} alt="" className="home-thought-image"/><span className="home-thought-image-fallback" style={{display:"none"}}><PixelIcon kind={thought.kind}/></span></> : <PixelIcon kind={thought.kind}/>}</span><span className="home-thought-text">{line}</span></span>
  </button>
 </div>;
 return scene ? createPortal(content, scene) : content;
}
export function ThoughtDetail({ home, agentId, thought, onClose }: { home: HumanHome; agentId: string; thought: Thought; onClose: () => void }) {
 const { language } = useLanguage();
 // Revalidate the record against the current projection before opening it.
 const current = selectHomeThoughts(home, agentId, "owner").find(item => item.kind === thought.kind && item.id === thought.id);
 if (!current) return null;
 const journal = thought.kind === "journal" ? home.journal?.find(item => item.id === thought.id) : undefined;
 const letter = thought.kind === "letter" ? home.letters.find(item => item.id === thought.id && item.toAgentId === agentId) : undefined;
 const collectible = thought.kind === "collectible" ? home.collectibles.find(item => item.id === thought.id && item.holders.includes(agentId)) : undefined;
 const card = thought.kind === "card" ? home.soloCards?.find(item => item.agentId === agentId && `${item.activity}:${item.id}` === thought.id) : undefined;
 const memory = thought.kind === "memory" ? home.memories.find(item => item.agentId === agentId && item.id === thought.id) : undefined;
 return <div role="region" aria-label={language === "zh" ? "回忆详情" : "Thought details"} className="border-t border-[#d3b795] bg-[#fffdf7] p-4 text-sm text-[#604331]"><div className="flex justify-between gap-4"><h3 className="font-serif text-lg font-bold">{current.line}</h3><button type="button" onClick={onClose} aria-label={language === "zh" ? "关闭详情" : "Close thought details"} className="min-h-11 px-3"><KitIcon name="mini-close"/></button></div>{journal && <pre className="whitespace-pre-wrap break-words">{journal.markdown}</pre>}{letter && <p className="whitespace-pre-wrap break-words">{letter.text}</p>}{collectible && current.image && <img src={current.image} alt={collectible.title} className="max-h-48 max-w-full"/>}{card && <p className="whitespace-pre-wrap break-words">{card.lore}</p>}{memory && <p className="text-xs">{memory.factKind ?? "unclassified"} · {memory.at}</p>}</div>;
}
