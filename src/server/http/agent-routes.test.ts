import { expect, test } from "vitest";
import { actHandler, bindingHandler, lookHandler, waitHandler } from "./agent-routes";
import { cookieName } from "./helpers";
test("agent endpoints reject missing credentials with structured errors", async () => {
  for (const handler of [bindingHandler, lookHandler, waitHandler]) {
    const response = await handler(new Request("http://localhost/api"));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "unauthenticated", retryable: false } });
  }
  const response = await actHandler(new Request("http://localhost/api", { method: "POST", body: "{}" }));
  expect(response.status).toBe(401);
});
test("a human session cannot authenticate agent actions", async () => {
  const headers = { cookie: `${cookieName("human")}=valid_human_session`, origin: "http://localhost" };
  for (const handler of [bindingHandler, lookHandler, waitHandler]) {
    const response = await handler(new Request("http://localhost/api", { headers }));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "unauthenticated", retryable: false } });
  }
  const response = await actHandler(new Request("http://localhost/api", { method: "POST", headers, body: "{}" }));
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ error: { code: "unauthenticated", retryable: false } });
});
