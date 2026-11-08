import { expect, test } from "vitest";
import { cameraOffset } from "./plaza-camera";
test("camera centers a companion in a cropped world and clamps at both edges", () => {
 expect(cameraOffset(390, 1266, 50)).toBe(438);
 expect(cameraOffset(390, 1266, 6)).toBe(0);
 expect(cameraOffset(390, 1266, 96)).toBe(876);
 expect(cameraOffset(1440, 1440, 6)).toBe(0);
});
