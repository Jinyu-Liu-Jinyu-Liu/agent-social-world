import { expect, it } from "vitest";
import { actionRedirect, failure, redirect } from "./http";

it.each(["http://localhost:3200", "http://internal:3000"])("keeps native action and wait redirects on the browser origin despite internal host %s", internal => {
  const response = redirect(new Request(`${internal}/play/action`, { headers: { host: "127.0.0.1:3200" } }), 'Saved & <script>"');
  expect(response.status).toBe(303);
  const location = response.headers.get("location")!;
  expect(location).toMatch(/^\/play\?result=/);
  const target = new URL(location, "http://127.0.0.1:3200/play/action");
  expect(target.origin).toBe("http://127.0.0.1:3200");
  expect(target.searchParams.get("result")).toBe('Saved & <script>"');
});

it("preserves Unicode receipt metadata and escapes HTML error messages", () => {
  const response = actionRedirect(new Request("https://example.test/play/action"), "Saved", { ok: true, result: { summary: "纸飞机 🐸" } });
  expect(JSON.parse(response.headers.get("X-ASW-Outcome")!)).toEqual({ ok: true, result: { summary: "纸飞机 🐸" } });
  const error = { code: "invalid_action" as const, retryable: false, message: "<img src=x> 你好" };
  const failed = failure(error);
  expect(JSON.parse(failed.headers.get("X-ASW-Error")!)).toEqual(error);
  return expect(failed.text()).resolves.toBe("&lt;img src=x&gt; 你好");
});
