import { expect, test } from "vitest";
import { cameraOffset, groupCameraOffset } from "./plaza-camera";
test("camera centers a companion in a cropped world and clamps at both edges", () => {
 expect(cameraOffset(390, 1266, 50)).toBe(438);
 expect(cameraOffset(390, 1266, 6)).toBe(0);
 expect(cameraOffset(390, 1266, 96)).toBe(876);
 expect(cameraOffset(1440, 1440, 6)).toBe(0);
});

test("camera fits nearby companions but keeps individual navigation for a wide group", () => {
 expect(groupCameraOffset(390, 1266, [{ center: 500, width: 100 }, { center: 700, width: 100 }])).toBe(405);
 expect(groupCameraOffset(390, 1266, [{ center: 100, width: 100 }, { center: 700, width: 100 }])).toBeUndefined();
 expect(groupCameraOffset(390, 1266, [])).toBeUndefined();
});
