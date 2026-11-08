import { expect, test } from "vitest";
import type { Movement } from "../../contracts";
import { avoidBodies } from "./avoid-bodies";

const move: Movement = { startedAt:"2026-11-07T00:00:00.000Z", endsAt:"2026-11-07T00:00:04.000Z", path:[{x:10,y:90,z:0,phase:"walk"},{x:90,y:90,z:0,phase:"walk"}] };
test("detours around a disclosed stationary body when a walkable waypoint exists", () => {
 const result=avoidBodies(move,[{x:50,y:90}]);
 expect(result.path).toHaveLength(3);
 expect(result.path[1].y).toBeLessThan(90);
 expect(result.startedAt).toBe(move.startedAt); expect(result.endsAt).toBe(move.endsAt);
 expect(move.path).toHaveLength(2);
});
test("leaves a route unchanged when the body is clear or starts on it", () => {
 expect(avoidBodies(move,[{x:50,y:75}])).toBe(move);
 expect(avoidBodies(move,[{x:10,y:90}])).toBe(move);
});
