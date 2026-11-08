import { describe, expect, it, vi } from "vitest";
vi.mock("../db/client", () => ({ getConnection: () => ({ db: {} }) }));
import { authHandler } from "./human-auth";

const valid = { email: "person@example.test", password: "12345678", publicName: "Person", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, plazaRangeKm: 5, idempotencyKey: "intent-test-123" };
describe("human validation errors", () => {
  it.each([
    [{ ...valid, password: "secret" }, "Password must be at least 8 characters."],
    [{ ...valid, location: undefined }, "Choose a place or use your location."],
    [{ ...valid, plazaRangeKm: 42 }, "Choose a plaza range: 0.5, 5, 50 or 500 km."],
  ])("returns a safe field message", async (body, message) => {
    const response = await authHandler(new Request("http://localhost/api/human/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), "signup");
    expect(response.status).toBe(400);
    const result = await response.json();
    expect(result.error).toEqual({ code: "invalid_action", retryable: false, message });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(JSON.stringify(result)).not.toContain("intent-test-123");
  });
});
