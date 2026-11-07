import { vi } from "vitest";
// Test-only cloud seam. Production has no local-only/fail-open configuration.
vi.mock("./src/server/services/model-armor-runtime", async () => {
  const { detectOutgoing, POLICY_VERSION } = await import("./src/server/safety/detector");
  return { screenOutgoing: vi.fn(async (text: string) => ({ ok: true, detection: detectOutgoing(text) })), screeningPolicyVersion: vi.fn(() => `${POLICY_VERSION}-test`) };
});
