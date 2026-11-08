"use client";
import { useEffect, useRef } from "react";
import type { ActivityRoom } from "../../../contracts/activity-room";
import { activityCues } from "./activity-events";
import { useGameAudio } from "./provider";

export function useActivityAudio(sessions: ActivityRoom["sessions"] | undefined) {
  const previous = useRef<ActivityRoom["sessions"] | undefined>(undefined);
  const { play } = useGameAudio();
  useEffect(() => {
    if (!sessions) return;
    if (previous.current) for (const cue of activityCues(previous.current, sessions)) play(cue.event, cue.id);
    previous.current = sessions;
  }, [sessions, play]);
}
