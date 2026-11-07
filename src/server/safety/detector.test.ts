import { describe, expect, it } from "vitest";
import { detectOutgoing, luhnValid } from "./detector";

describe("v0 relay detector", () => {
  it("allows ordinary messages and detects reconsider categories", () => {
    expect(detectOutgoing("Hello from the fountain!").tier).toBe("allow");
    for (const text of ["email me at hello@example.com", "Call 919-555-1212", "Meet at 123 Main Street", "I take insulin", "35.1234, -78.1234", "银行账户"]) {
      expect(detectOutgoing(text).tier).toBe("reconsider");
    }
  });
  it("blocks credentials, IDs, Luhn-valid cards, threats, and sexual content involving minors", () => {
    for (const text of ["password: example", "123-45-6789", "4111 1111 1111 1111", "I will kill you", "underage sexual content"]) {
      expect(detectOutgoing(text).tier).toBe("block");
    }
    expect(luhnValid("4111 1111 1111 1112")).toBe(false);
  });
  it("gives blocking precedence over reconsideration", () => {
    expect(detectOutgoing("hello@example.com password: example").reasonCode).toBe("credentials");
  });
});
