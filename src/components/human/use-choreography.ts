"use client";
import { useEffect, useState } from "react";
import { choreographyNow, subscribeChoreography } from "../../lib/realtime/choreography-bus";
import { choreography, ChoreographyQueue, type CueFrame } from "./choreography";

export function useChoreography(actorId: string, roomsKey: string) {
 const [current, setCurrent] = useState<{ roomsKey: string; frame: CueFrame }>();
 useEffect(() => {
  const events = new ChoreographyQueue();
  const allowedRooms = new Set(roomsKey.split("|"));
  let timer: ReturnType<typeof setTimeout> | undefined, active = false, stopped = false;
  const pump = () => {
   if (stopped || active) return;
   const cue = events.take(choreographyNow());
   if (!cue) {
    const nextAt = events.nextAt;
    if (nextAt !== undefined) timer = setTimeout(pump, Math.min(1000, Math.max(0, nextAt - choreographyNow())));
    return;
   }
   const frames = choreography(cue).map(frame => ({ ...frame, cueId: cue.cursor })); let index = 0; active = true;
   const advance = () => {
    if (stopped) return;
    if (index >= frames.length) { active = false; setCurrent(undefined); pump(); return; }
    const next = frames[index++]; setCurrent({ roomsKey, frame: next });
    // Bursts accelerate instead of displaying stale actions long after reconnect.
    timer = setTimeout(advance, events.length > 1 ? Math.min(100, next.ms) : next.ms);
   };
   advance();
  };
  const receive = (cue: Parameters<Parameters<typeof subscribeChoreography>[1]>[0]) => {
   if (!allowedRooms.has(cue.room)) return;
   events.enqueue(cue);
   // Batch simultaneous streams before ordering by cursor.
   if (!active) { if (timer) clearTimeout(timer); timer = setTimeout(pump, 50); }
  };
  const unsubscribe = subscribeChoreography(actorId, receive);
  return () => { stopped = true; unsubscribe(); if (timer) clearTimeout(timer); };
 }, [actorId, roomsKey]);
 return current?.roomsKey === roomsKey ? current.frame : undefined;
}
