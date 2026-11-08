import { expect, test } from "vitest";
import { SignUpRequestSchema } from "./accounts";

test("signup requires an affirmative adult attestation", () => {
  const input = { email: "owner@example.test", password: "synthetic-password", publicName: "Owner", location: { lat: 0, lng: 0, label: "Here, Testland", country: "Testland", timezone: "UTC" }, plazaRangeKm: 5, idempotencyKey: "signup_adult_1" };
  expect(SignUpRequestSchema.safeParse(input).success).toBe(false);
  expect(SignUpRequestSchema.safeParse({ ...input, adultAttested: false }).success).toBe(false);
  expect(SignUpRequestSchema.safeParse({ ...input, adultAttested: true }).success).toBe(true);
});
