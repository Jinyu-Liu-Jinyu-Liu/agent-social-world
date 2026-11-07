import { expect, it } from "vitest";
import { newCsrfToken, validFormOrigin } from "./csrf";
it("requires a matching random token when the origin is absent, null or foreign", () => {
  const token = newCsrfToken(), form = new FormData(); form.set("csrfToken", token);
  const request = (origin: string, cookie = token) => new Request("http://localhost:3100/play/action", { headers: { origin, cookie: `__Host-asw_csrf=${cookie}` } });
  expect(validFormOrigin(request("null"), form)).toBe(true);
  expect(validFormOrigin(request("null", newCsrfToken()), form)).toBe(false);
  expect(validFormOrigin(request("null", ""), form)).toBe(false);
  expect(validFormOrigin(request("http://localhost:3100", ""), new FormData())).toBe(true);
  expect(validFormOrigin(request("https://evil.test", ""), form)).toBe(false);
});
