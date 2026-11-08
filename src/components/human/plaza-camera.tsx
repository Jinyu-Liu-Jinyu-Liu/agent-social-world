"use client";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { useLanguage } from "./language";

/** Pan the existing world; never change shared actor positions to fit a viewer. */
export function cameraOffset(viewport: number, canvas: number, xPercent: number) {
 return Math.max(0, Math.min(Math.max(0, canvas - viewport), canvas * xPercent / 100 - viewport / 2));
}
/** Center all visible companions when their full horizontal footprints fit. */
export function groupCameraOffset(viewport: number, canvas: number, footprints: { center: number; width: number }[]): number | undefined {
 if (!footprints.length) return undefined;
 const left = Math.min(...footprints.map(p => p.center - p.width / 2));
 const right = Math.max(...footprints.map(p => p.center + p.width / 2));
 if (right - left > viewport) return undefined;
 return Math.max(0, Math.min(Math.max(0, canvas - viewport), (left + right - viewport) / 2));
}
export function PlazaCamera({ children, ownId, agents }: { children: ReactNode; ownId?: string; agents: { id: string; name: string }[] }) {
 const viewport = useRef<HTMLDivElement>(null);
 const world = useRef<HTMLDivElement>(null);
 const selected = useRef<string | undefined>(undefined);
 const { language } = useLanguage();
 const focus = useCallback((id: string | undefined, smooth = false, select = false) => {
  if (!id || !viewport.current || !world.current) return;
  const actor = Array.from(world.current.querySelectorAll<HTMLElement>("[data-agent-id]")).find(element => element.dataset.agentId === id);
  if (!actor) return;
  if (select) selected.current = id;
  const left = cameraOffset(viewport.current.clientWidth, world.current.offsetWidth, Number(actor.dataset.slotX));
  if (smooth) viewport.current.scrollTo({ left, behavior: "smooth" });
  else viewport.current.scrollLeft = left;
 }, []);
 const ids = agents.map(agent => agent.id).join("|");
 useEffect(() => {
  const update = () => {
   if (selected.current && ids.split("|").includes(selected.current)) { focus(selected.current); return; }
   if (!viewport.current || !world.current) return;
   const canvas = world.current.offsetWidth;
   const footprints = Array.from(world.current.querySelectorAll<HTMLElement>("[data-agent-id]"))
    .filter(actor => ids.split("|").includes(actor.dataset.agentId ?? ""))
    .map(actor => ({ center: canvas * Number(actor.dataset.slotX) / 100, width: Math.max(actor.offsetWidth, actor.querySelector<HTMLElement>("[data-thought-name]")?.offsetWidth ?? 0) }));
   const left = groupCameraOffset(viewport.current.clientWidth, canvas, footprints);
   if (left === undefined) focus(ownId); else viewport.current.scrollLeft = left;
  };
  update();
  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
  if (viewport.current) observer?.observe(viewport.current);
  const movement = new MutationObserver(update);
  if (world.current) movement.observe(world.current, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-slot-x"] });
  window.addEventListener("resize", update);
  return () => { observer?.disconnect(); movement.disconnect(); window.removeEventListener("resize", update); };
 }, [focus, ownId, ids]);
 return <><div ref={viewport} className="absolute inset-0 overflow-x-auto overflow-y-hidden" style={{ touchAction: "pan-x" }} aria-label={language === "zh" ? "广场视野，可左右滑动" : "Plaza view, swipe to look around"} tabIndex={0}><div ref={world} style={{ position: "absolute", width: "max(100%, 150cqh)", height: "max(100%, 66.666667cqw)", left: 0, top: "50%", transform: "translateY(-50%)" }}>{children}</div></div>{agents.length > 0 && <nav aria-label={language === "zh" ? "找到伙伴" : "Find companions"} className="absolute left-3 top-24 z-[120] max-w-[45%]"><details className="rounded-xl border border-[#b89770] bg-[#fffbedee] p-2"><summary className="min-h-7 cursor-pointer text-sm">{language === "zh" ? "找到伙伴" : "Find companions"} ({agents.length})</summary><div className="grid max-h-48 gap-1 overflow-auto">{agents.map(agent => <button type="button" key={agent.id} onClick={event => { focus(agent.id, true, true); event.currentTarget.closest("details")?.removeAttribute("open"); }} className="min-h-11 shrink-0 rounded-xl border border-[#b89770] bg-[#fffbedee] px-3 text-sm">{agent.name}{agent.id === ownId ? language === "zh" ? "（你的伙伴）" : " (your companion)" : ""}</button>)}</div></details></nav>}</>;
}
