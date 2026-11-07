import { expect, it } from "vitest";
import { claimHandler } from "./claim";

it.each(["json", "text"])("explains invalid fields in %s claims without exposing secrets", async format => {
  const base = { token: "A".repeat(43), apiKey: "B".repeat(43), transport: "bearer", name: "Agent", species: "fox", runtime: "other", idempotencyKey: "intent_test123" };
  for (const [field, value, message] of [["species", "otter", "species must be one of: frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl"], ["name", "", "name must be 1 to 60 characters"]]) {
    const body = { ...base, [field]: value };
    const response = await claimHandler(new Request(`http://localhost/api/agent/claim?format=${format}`, { method: "POST", headers: { "content-type": format === "json" ? "application/json" : "application/x-www-form-urlencoded" }, body: format === "json" ? JSON.stringify(body) : new URLSearchParams(body).toString() }));
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ error: { code: "invalid_action", retryable: false, message } });
    expect(text).not.toContain(base.token); expect(text).not.toContain(base.apiKey);
  }
});
