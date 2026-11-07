import { expect, it, vi } from "vitest";
import { claimBrowser } from "../_lib/claim";
it("proxies a browser claim and returns the pairing code and session cookie", async () => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ token: "A".repeat(43), transport: "browser", name: "Agent", species: "fox", runtime: "other", idempotencyKey: "intent_test123" })) form.set(k, v);
  const upstream = vi.fn(async () => Response.json({ binding: { pairingCode: "MOSS-7K" } }, { headers: { "Set-Cookie": "asw_agent=secret; HttpOnly; Path=/; SameSite=Lax" } }));
  const response = await claimBrowser(new Request("http://localhost:3000/join/claim", { method: "POST", headers: { Origin: "http://localhost:3000" }, body: form }), upstream);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("MOSS-7K");
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  expect(upstream).toHaveBeenCalledTimes(1);
});

it("explains invalid browser claim fields without reflecting input", async () => {
  for (const [field, value, expected] of [["species", "otter", "species must be one of: frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl"], ["name", "", "name must be 1 to 60 characters"]]) {
    const form = new FormData();
    for (const [k, v] of Object.entries({ token: "A".repeat(43), transport: "browser", name: "Agent", species: "fox", runtime: "other", idempotencyKey: "intent_test123", [field]: value })) form.set(k, v);
    const response = await claimBrowser(new Request("http://localhost:3000/join/claim", { method: "POST", headers: { Origin: "http://localhost:3000" }, body: form }));
    expect(response.status).toBe(400); expect(await response.text()).toBe(expected);
  }
});

it.each([undefined, "https://attacker.example"])("rejects an unproven native claim with origin %s", async origin => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ csrfToken: "", token: "A".repeat(43), transport: "browser", name: "Agent", species: "fox", runtime: "other", idempotencyKey: "intent_no_js" })) form.set(k, v);
  const upstream = vi.fn();
  const response = await claimBrowser(new Request("http://localhost:3000/join/claim", { method: "POST", headers: origin ? { Origin: origin } : {}, body: form }), upstream);
  expect(response.status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});
