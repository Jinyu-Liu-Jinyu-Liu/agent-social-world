import { expect, test } from "vitest";
import { OnboardingApprovalSchema, OnboardingDraftSchema } from "./onboarding";
import examples from "./fixtures/examples.json";

test("onboarding contracts preserve existing payloads and reject identity, unsafe proposals, and invalid versions", () => {
  const draft = examples.OnboardingDraftSchema, approval = examples.OnboardingApprovalSchema;
  expect(OnboardingDraftSchema.safeParse(draft).success).toBe(true);
  expect(OnboardingDraftSchema.safeParse({ ...draft, disclosure: null }).success).toBe(true);
  expect(OnboardingDraftSchema.safeParse({ ...draft, ownerId: "hum_other" }).success).toBe(false);
  expect(OnboardingDraftSchema.safeParse({ ...draft, disclosure: { intent: { value: ["relationship"], reason: "Guess" } } }).success).toBe(false);
  const city = { label: "Durham, United States", country: "United States", timezone: "America/New_York", lat: 36, lng: -78.9 };
  expect(OnboardingDraftSchema.safeParse({ ...draft, cityProposal: city }).success).toBe(true);
  expect(OnboardingDraftSchema.safeParse({ ...draft, cityProposal: { ...city, lat: 36.123 } }).success).toBe(false);
  expect(OnboardingDraftSchema.safeParse({ ...draft, cityProposal: { ...city, region: "North Carolina" } }).success).toBe(false);
  expect(OnboardingDraftSchema.safeParse({ ...draft, card: { ...draft.card, version: 2 } }).success).toBe(false);
  expect(OnboardingApprovalSchema.safeParse(approval).success).toBe(true);
  expect(OnboardingApprovalSchema.safeParse({ ...approval, city }).success).toBe(true);
  expect(OnboardingApprovalSchema.safeParse({ ...approval, disclosureVersion: -1 }).success).toBe(false);
  expect(OnboardingApprovalSchema.safeParse({ ...approval, humanId: "hum_other" }).success).toBe(false);
});
