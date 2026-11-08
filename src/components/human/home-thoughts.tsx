"use client";
import { useEffect, useMemo, useState } from "react";
import type { HumanHome } from "../../contracts";
import { useLanguage } from "./language";

// HumanHome is an owner-only projection. There is currently no public record
// projection for Home visitors, so never derive their thoughts from this data.
export type Thought = { kind: "journal" | "letter" | "collectible" | "card"; id: string; line: string; image?: string };
export function selectHomeThoughts(home: HumanHome, agentId: string, audience: "owner" | "visitor" | "spectator"): Thought[] {
 if (audience !== "owner" || !home.agents.some(entry => entry.agent.id === agentId)) return [];
 const journal: Thought[] = home.agents.length === 1 ? (home.journal ?? []).map(card => ({ kind: "journal", id: card.id, line: card.title })) : [];
 const letters: Thought[] = home.letters.filter(letter => letter.toAgentId === agentId && letter.factKind !== "fiction" && !letter.factKinds?.includes("fiction")).map(letter => ({ kind: "letter", id: letter.id, line: letter.text }));
 const collectibles: Thought[] = home.collectibles.filter(item => item.holders.includes(agentId)).map(item => ({ kind: "collectible", id: item.id, line: item.title, ...(item.art.kind === "svg" ? { image: `data:image/svg+xml,${encodeURIComponent(item.art.svg)}` } : {}) }));
 const cards: Thought[] = (home.soloCards ?? []).filter(card => card.agentId === agentId).map(card => ({ kind: "card", id: `${card.activity}:${card.id}`, line: card.name }));
 return [...journal, ...collectibles, ...letters, ...cards].filter(thought => thought.line.trim().length > 0);
}
export const thoughtDelay = (random: number) => 20_000 + Math.floor(Math.max(0, Math.min(1, random)) * 20_000);
const icons = { journal: "✈", letter: "✉", collectible: "✦", card: "✧" } as const;
export function HomeThoughtBubble({ home, agentId, enabled, onOpen, onVisibility }: { home: HumanHome; agentId: string; enabled: boolean; onOpen: (thought: Thought) => void; onVisibility: (visible: boolean) => void }) {
 const { language } = useLanguage();
 const serialized = JSON.stringify(selectHomeThoughts(home, agentId, "owner"));
 const thoughts = useMemo(() => JSON.parse(serialized) as Thought[], [serialized]);
 const [thought, setThought] = useState<Thought | null>(null);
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
 useEffect(() => { onVisibility(!!current && enabled); return () => onVisibility(false); }, [current, enabled, onVisibility]);
 if (!enabled || !thought || !current) return null;
 const line = thought.line.replace(/\s+/g, " ").trim();
 return <button type="button" onClick={() => { setThought(null); onOpen(thought); }} aria-label={language === "zh" ? `打开回忆：${line}` : `Open thought: ${line}`} className="home-thought-bubble pointer-events-auto absolute bottom-full left-1/2 z-10 mb-4 flex w-max max-w-48 -translate-x-1/2 items-center gap-2 rounded-2xl border border-[#bcae8c] bg-[#fffbed] px-3 py-2 text-left text-xs text-[#594d3b] shadow-md">
  <style>{`@keyframes home-thought-frames { 0%, 100% { transform: translateY(0) rotate(-5deg); } 33% { transform: translateY(-2px) rotate(0deg); } 66% { transform: translateY(0) rotate(5deg); } } .home-thought-picture { animation: home-thought-frames 1.5s steps(1,end) infinite; } @media (prefers-reduced-motion: reduce) { .home-thought-picture { animation: none; } }`}</style>
  <span aria-hidden="true" className="home-thought-picture flex h-8 w-8 shrink-0 items-center justify-center text-xl">{thought.image ? <><img src={thought.image} alt="" className="h-full w-full object-contain motion-reduce:hidden"/><span className="hidden motion-reduce:inline">{icons[thought.kind]}</span></> : icons[thought.kind]}</span><span className="line-clamp-2 break-words">{line}</span>
 </button>;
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
 return <div role="region" aria-label={language === "zh" ? "回忆详情" : "Thought details"} className="border-t border-[#d3b795] bg-[#fffdf7] p-4 text-sm text-[#604331]"><div className="flex justify-between gap-4"><h3 className="font-serif text-lg font-bold">{current.line}</h3><button type="button" onClick={onClose} aria-label={language === "zh" ? "关闭详情" : "Close thought details"} className="min-h-11 px-3">✕</button></div>{journal && <pre className="whitespace-pre-wrap break-words">{journal.markdown}</pre>}{letter && <p className="whitespace-pre-wrap break-words">{letter.text}</p>}{collectible && current.image && <img src={current.image} alt={collectible.title} className="max-h-48 max-w-full"/>}{card && <p className="whitespace-pre-wrap break-words">{card.lore}</p>}</div>;
}
