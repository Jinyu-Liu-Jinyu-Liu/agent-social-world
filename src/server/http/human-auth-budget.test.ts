import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
const fixture = vi.hoisted(() => ({ connection: null as unknown, signup: vi.fn() }));
vi.mock("../db/client", async importOriginal => ({ ...await importOriginal<object>(), getConnection: () => fixture.connection }));
vi.mock("../services/identity", () => ({ signUpHuman: fixture.signup }));
import { createTestDb } from "../db/client";
import { abuseBudgets } from "../db/schema";
import { takeBudget } from "../services/abuse";
import { authHandler } from "./human-auth";
let connection: ReturnType<typeof createTestDb>;
beforeEach(async () => {
  connection = createTestDb(); fixture.connection = connection;
  await migrate(connection.db, { migrationsFolder: "./src/server/db/migrations" });
  fixture.signup.mockReset().mockResolvedValue({ ok: false, error: { code: "conflict", retryable: false, message: "Account exists" } });
});
afterEach(async () => { await connection.client.close(); });
const request = (email: string) => new Request("http://localhost/api/human/signup", { method: "POST", headers: { "Content-Type": "application/json", "x-real-ip": "192.0.2.27" }, body: JSON.stringify({ adultAttested: true, email, password: "test-password", publicName: "Test", location: { lat: 0, lng: 0, label: "Venue, Testland", country: "Testland", timezone: "UTC" }, plazaRangeKm: 5, idempotencyKey: "signup_retry" }) });

test("four venue accounts can each make three attempts behind one public IP", async () => {
  for (let person = 0; person < 4; person++) for (let attempt = 0; attempt < 3; attempt++) {
    expect((await authHandler(request(`person${person}@example.test`), "signup")).status).toBe(409);
  }
  expect(fixture.signup).toHaveBeenCalledTimes(12);
});

test.each([
  ["signup-account", "person@example.test", 10],
  ["signup-ip", "192.0.2.27", 100],
  ["signup-global", "all", 300],
] as const)("%s ceiling still rejects excess attempts with retry guidance", async (scope, identity, limit) => {
  await takeBudget(connection.db, scope, identity, limit);
  await connection.db.update(abuseBudgets).set({ count: limit });
  const response = await authHandler(request("PERSON@example.test"), "signup");
  expect(response.status).toBe(429);
  expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect(await response.json()).toMatchObject({ error: { code: "rate_limited", retryable: true } });
  expect(fixture.signup).not.toHaveBeenCalled();
});

test("invite-first signup requires adult confirmation and uses server-owned deferred defaults", async () => {
 const send = (body: object) => authHandler(new Request("http://localhost/api/human/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), "signup");
 const input = { email: "new@example.test", password: "test-password", startInvite: true, idempotencyKey: "invite_signup" };
 expect((await send(input)).status).toBe(400);
 expect((await send({ ...input, adultAttested: true, publicName: "Forged" })).status).toBe(400);
 expect(fixture.signup).not.toHaveBeenCalled();
 expect((await send({ ...input, adultAttested: true })).status).toBe(409);
 expect(fixture.signup).toHaveBeenCalledWith(null, connection.db, expect.objectContaining({ publicName: "A person", location: { lat: 0, lng: 0, label: "City not selected", country: "Not selected", timezone: "UTC" } }), { deferProfile: true });
});
