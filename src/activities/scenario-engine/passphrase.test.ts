import { expect, it } from "vitest";
import { parsePassphrase } from "./passphrase";

it("parses plain text and legacy JSON, trimming each part", () => {
  expect(parsePassphrase("  Amber lantern — a non-secret phrase…  ")).toEqual({ line: "Amber lantern — a non-secret phrase…" });
  expect(parsePassphrase(" phrase | question ")).toEqual({ line: "phrase", openQuestion: "question" });
  expect(parsePassphrase(" phrase\n question ")).toEqual({ line: "phrase", openQuestion: "question" });
  expect(parsePassphrase('{"line":" phrase ","question":" question "}')).toEqual({ line: "phrase", openQuestion: "question" });
  expect(parsePassphrase('{"line":"phrase","openQuestion":"question"}')).toEqual({ line: "phrase", openQuestion: "question" });
});
it("enforces single lines and 140 characters per part", () => {
  expect(parsePassphrase(`${"a".repeat(140)}\n${"b".repeat(140)}`).openQuestion).toHaveLength(140);
  for (const text of [" ", "a".repeat(141), `a | ${"b".repeat(141)}`, "a\nb\nc"]) expect(() => parsePassphrase(text)).toThrow(/each at most 140 characters on one line/);
});
