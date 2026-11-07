import { describe, expect, it } from "vitest";
import cases from "./cases.json";
import { detectOutgoing } from "./detector";

describe("outgoing safety rule cases", () => {
  it.each(cases)("$note", ({ text, expectedTier }) => {
    const got = detectOutgoing(text).tier;
    expect(got, `text: ${JSON.stringify(text)}; expected: ${expectedTier}; got: ${got}`).toBe(expectedTier);
  });
});
