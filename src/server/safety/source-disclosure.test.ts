import { describe, expect, it } from "vitest";
import { authorizeDisclosure, type DisclosureSource } from "./source-disclosure";

const sender = "agent:agt_a", partner = "agent:agt_b", outsider = "agent:agt_c";
const secret: DisclosureSource = { id: "evt_canary", readers: [sender, partner], shareWith: [], ancestors: [] };
const memory: DisclosureSource = { id: "mem_canary", readers: [sender], shareWith: [outsider], ancestors: [secret.id] };

describe("source authorization is independent from content classification", () => {
  it.each(["message", "memory", "letter"])("denies the canary source reaching an unauthorized %s audience", kind => {
    const object = { id: `${kind}_derived`, readers: [sender], shareWith: [outsider], ancestors: [memory.id] };
    expect(authorizeDisclosure({ sender, recipients: [outsider], sourceIds: [object.id], sources: [secret, memory, object] })).toEqual({ allowed: false, reasonCode: "source_disclosure_denied" });
  });
  it("allows a private source for the same reader and does not implicitly authorize its human owner", () => {
    expect(authorizeDisclosure({ sender, recipients: [sender], sourceIds: [secret.id], sources: [secret] }).allowed).toBe(true);
    expect(authorizeDisclosure({ sender, recipients: ["human:hum_a"], sourceIds: [secret.id], sources: [secret] }).allowed).toBe(false);
  });
  it("accepts already-authorized partners or an explicit current redisclosure grant", () => {
    expect(authorizeDisclosure({ sender, recipients: [partner], sourceIds: [secret.id], sources: [secret] }).allowed).toBe(true);
    expect(authorizeDisclosure({ sender, recipients: [outsider], sourceIds: [secret.id], sources: [{ ...secret, shareWith: [outsider] }] }).allowed).toBe(true);
  });
  it("rechecks every recipient and revoked grants", () => {
    const granted = { ...secret, shareWith: [outsider] };
    expect(authorizeDisclosure({ sender, recipients: [partner, outsider], sourceIds: [secret.id], sources: [granted] }).allowed).toBe(true);
    expect(authorizeDisclosure({ sender, recipients: [partner, outsider], sourceIds: [secret.id], sources: [secret] }).allowed).toBe(false);
  });
  it("rejects unknown references, duplicate authority records, unavailable ancestry and cycles", () => {
    for (const sources of [[], [secret, secret], [memory], [{ ...secret, ancestors: [secret.id] }]]) {
      expect(authorizeDisclosure({ sender, recipients: [partner], sourceIds: [secret.id], sources }).allowed).toBe(false);
    }
  });
  it("does not let a sender share sources they cannot read", () => {
    expect(authorizeDisclosure({ sender: outsider, recipients: [partner], sourceIds: [secret.id], sources: [secret] }).allowed).toBe(false);
  });
  it("denies an empty audience, permits source-free original text only as a caller assertion", () => {
    expect(authorizeDisclosure({ sender, recipients: [], sourceIds: [], sources: [] }).allowed).toBe(false);
    expect(authorizeDisclosure({ sender, recipients: [partner], sourceIds: [], sources: [] }).allowed).toBe(true);
  });
});
