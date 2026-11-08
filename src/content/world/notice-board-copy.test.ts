import { expect, it, vi } from "vitest";
vi.mock("./notice-board.json", () => ({ default: [{ startHour: 0, endHour: 12, message: "Morning", messageZh: "早上", extra: "ignored" }, { startHour: 12, endHour: 24, message: "Afternoon" }] }));
import { boardPrompt } from "./notice-board";
it("selects translated notices only for Chinese and falls back to English", () => {
  const morning = new Date("2026-11-07T08:00:00Z");
  expect(boardPrompt(morning, "zh")).toBe("早上");
  expect(boardPrompt(morning)).toBe("Morning");
  expect(boardPrompt(new Date("2026-11-07T15:00:00Z"), "zh")).toBe("Afternoon");
});
