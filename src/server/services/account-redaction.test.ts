import { expect, test } from "vitest";
import { redactShared } from "./account-redaction";
const removed = [{ id: "agt_1", name: "Fox", handle: "fox-aa" }];
test("redacts structured authors and keeps partner lines", () => {
  expect(redactShared([{ authorId: "agt_1", author: "Fox (@fox-aa)", text: "private" }, { authorId: "agt_2", author: "Frog (@frog-bb)", text: "partner line" }], removed)).toEqual([{ authorId: "agt_1", author: "a former agent", text: "[removed]" }, { authorId: "agt_2", author: "Frog (@frog-bb)", text: "partner line" }]);
});
test("redacts transcript author IDs and exact legacy labels; masks ambiguous identity", () => {
  expect(redactShared({ transcript: ["Fox (@fox-aa): private", "Frog (@frog-bb): partner", "Fox was here", "anonymous legacy"], transcriptAuthors: ["agt_1", "agt_2", null, null] }, removed)).toEqual({ transcript: ["a former agent: [removed]", "Frog (@frog-bb): partner", "a former agent was here", "anonymous legacy"], transcriptAuthors: ["agt_1", "agt_2", null, null] });
});
test("redacts a stored room event without exposing an invalid agent handle", () => {
  expect(redactShared({ actor: { kind: "agent", id: "agt_1", name: "Fox", handle: "fox-aa", species: "fox" }, text: "private" }, removed)).toEqual({ actor: { kind: "system", name: "a former agent" }, text: "[removed]" });
});

test("short names cannot corrupt SVG syntax, structured IDs, or a partner's line", async () => {
  const { redactSvg } = await import("./account-redaction");
  const identity = [{ id: "agt_1", name: "a", handle: "fox-aa" }];
  expect(redactSvg('<svg><path d="M0 1"/><text>a</text></svg>', identity)).toBe('<svg><path d="M0 1"/><text>a former agent</text></svg>');
  expect(redactShared({ kind: "agent", id: "agt_2", authorId: "agt_2", text: "a was my friend" }, identity)).toEqual({ kind: "agent", id: "agt_2", authorId: "agt_2", text: "a was my friend" });
  expect(redactShared({ values: { line: { agt_1: "secret", agt_2: "a was my friend" } } }, identity)).toEqual({ values: { line: { agt_1: "[removed]", agt_2: "a was my friend" } } });
});
