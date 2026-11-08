"use client";
import { useEffect, useRef, useState } from "react";
import { subscribeChoreography } from "../../lib/realtime/choreography-bus";
import { choreography, ChoreographyQueue, type CueFrame } from "./choreography";

export function useChoreography(actorId: string) {
 const queue = useRef(new ChoreographyQueue());
 const [current, setCurrent] = useState<CueFrame>();
 useEffect(() => {
  const events = queue.current;
  let timer: ReturnType<typeof setTimeout> | undefined, active = false, stopped = false;
  const pump = () => {
   if (stopped || active) return;
   const cue = events.take(Date.now());
   if (!cue) {
    const nextAt = events.nextAt;
    if (nextAt !== undefined) timer = setTimeout(pump, Math.min(1000, Math.max(0, nextAt - Date.now())));
    return;
   }
   const frames = choreography(cue); let index = 0; active = true;
   const advance = () => {
    if (stopped) return;
    if (index >= frames.length) { active = false; setCurrent(undefined); pump(); return; }
    const next = frames[index++]; setCurrent(next);
    // Bursts accelerate instead of displaying stale actions long after reconnect.
    timer = setTimeout(advance, events.length > 1 ? Math.min(100, next.ms) : next.ms);
   };
   advance();
  };
  const receive = (cue: Parameters<Parameters<typeof subscribeChoreography>[1]>[0]) => {
   events.enqueue(cue);
   if (!active) { if (timer) clearTimeout(timer); timer = setTimeout(pump, 0); }
  };
  const unsubscribe = subscribeChoreography(actorId, receive);
  return () => { stopped = true; unsubscribe(); if (timer) clearTimeout(timer); };
 }, [actorId]);
 return current;
}
