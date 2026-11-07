import { detectOutgoing } from "../safety/detector";

/** Recheck legacy text at every public projection. */
export function safeDisplayName(name: string, fallback: string): string {
  return detectOutgoing(name).tier === "allow" ? name : fallback;
}
