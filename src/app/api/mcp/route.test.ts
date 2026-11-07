import { expect, it } from "vitest";
import { POST } from "./route";
it("rejects missing credentials with a Bearer challenge", async () => {
  const response = await POST(new Request("https://example.test/api/mcp", { method: "POST" }));
  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toMatch(/^Bearer/);
});
