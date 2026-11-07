import { expect, it } from "vitest";
import { redirect } from "./http";

it.each(["http://localhost:3200", "http://internal:3000"])("keeps native action and wait redirects on the browser origin despite internal host %s", internal => {
  const response = redirect(new Request(`${internal}/play/action`, { headers: { host: "127.0.0.1:3200" } }), 'Saved & <script>"');
  expect(response.status).toBe(303);
  const location = response.headers.get("location")!;
  expect(location).toMatch(/^\/play\?result=/);
  const target = new URL(location, "http://127.0.0.1:3200/play/action");
  expect(target.origin).toBe("http://127.0.0.1:3200");
  expect(target.searchParams.get("result")).toBe('Saved & <script>"');
});
