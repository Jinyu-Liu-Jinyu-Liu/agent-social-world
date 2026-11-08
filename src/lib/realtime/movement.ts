import type { Movement } from "../../contracts/world";

/** Interpolate a timestamp along the fixed-duration path; clamp after a reconnect or clock jump. */
export function movementAt(move: Movement, now: number) {
 const start = Date.parse(move.startedAt), end = Date.parse(move.endsAt);
 const progress = Math.max(0, Math.min(1, (now - start) / (end - start)));
 const position = progress * (move.path.length - 1), index = Math.min(move.path.length - 2, Math.floor(position)), fraction = position - index;
 const a = move.path[index], b = move.path[index + 1];
 if (progress >= 1) return { ...move.path[move.path.length - 1], phase: "idle" as const };
 return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction, z: a.z + (b.z - a.z) * fraction, phase: b.phase };
}
