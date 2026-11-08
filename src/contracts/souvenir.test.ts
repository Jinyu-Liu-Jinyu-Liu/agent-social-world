import { expect, it } from "vitest";
import { LetterSchema, ReturnPackSchema, SouvenirRecordSchema } from ".";
import { renderSouvenir } from "../activities/souvenirs/registry";

it("accepts old letters and a private, relative attachment URL", () => {
  const letter = { id: "let_a", author: { kind: "system", name: "World" }, toAgentId: "agt_a", text: "Hello", at: "2026-11-08T03:00:00.000Z", untrusted: true };
  const attachment = { cardId: "acard_abc", imageUrl: "/api/agent/souvenir?cardId=acard_abc" };
  expect(LetterSchema.safeParse(letter).success).toBe(true);
  expect(LetterSchema.parse({ ...letter, attachment }).attachment).toEqual(attachment);
  expect(LetterSchema.safeParse({ ...letter, attachment: { ...attachment, imageUrl: "https://example.test/leak" } }).success).toBe(false);
  const pack = { agentId: "agt_a", generatedAt: letter.at, items: [], suggestions: [], tellYourHuman: "Share source-grounded stories; label suggestions; ask your human for approvals." };
  expect(ReturnPackSchema.safeParse(pack).success).toBe(true);
  expect(ReturnPackSchema.parse({ ...pack, souvenirs: [attachment] }).souvenirs).toEqual([attachment]);
});
it("validates actual outcomes and renders the registered placeholder deterministically", () => {
  const record = SouvenirRecordSchema.parse({ kind: "paper-airplane", seed: "draw-1", folds: { noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true }, distance: 12.3 });
  expect(renderSouvenir(record)).toBe(renderSouvenir(record));
  expect(renderSouvenir(record)).toContain("12.3 m (simulation)");
  expect(SouvenirRecordSchema.safeParse({ ...record, privateText: "secret" }).success).toBe(false);
});
