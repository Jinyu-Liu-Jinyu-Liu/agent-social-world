import { expect, test } from "vitest";
import { MovementSchema } from "../../contracts/world";
import { movementAt } from "./movement";

test("timed movement interpolates, clamps and catches up by timestamp", () => {
 const movement = MovementSchema.parse({ startedAt: "2026-01-01T00:00:00.000Z", endsAt: "2026-01-01T00:00:02.000Z", path: [{ x: 0, y: 0, z: 0, phase: "walk" }, { x: 10, y: 0, z: 0, phase: "walk" }, { x: 10, y: 10, z: 2, phase: "board", support: "bench" }] });
 const start = Date.parse(movement.startedAt);
 expect(movementAt(movement, start - 100).x).toBe(0);
 expect(movementAt(movement, start + 500)).toMatchObject({ x: 5, y: 0, phase: "walk" });
 expect(movementAt(movement, start + 1500)).toMatchObject({ x: 10, y: 5, z: 1, phase: "board" });
 expect(movementAt(movement, start + 3000)).toMatchObject({ x: 10, y: 10, z: 2, phase: "idle", support: "bench" });
});
