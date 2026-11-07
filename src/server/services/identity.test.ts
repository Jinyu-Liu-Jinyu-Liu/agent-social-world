import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, agentBindings, agentCredentials, humanSessions, humans } from "../db/schema";
import { authenticateAgent, authenticateHuman, getBinding, getHuman } from "./identity";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

test("authentication checks expiry, binding state, ownership, and immediate revocation", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "test@example.test", passwordHash: "unused", publicName: "Test", latitude: 35.99, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 0.5 });
    await db.insert(humanSessions).values([{ tokenHash: hash("valid"), humanId: "hum_1", expiresAt: new Date(Date.now() + 60_000) }, { tokenHash: hash("expired"), humanId: "hum_1", expiresAt: new Date(0) }]);
    expect(await authenticateHuman(null, db, { sessionToken: "valid" })).toEqual({ ok: true, value: { kind: "human", humanId: "hum_1" } });
    expect((await authenticateHuman(null, db, { sessionToken: "expired" })).ok).toBe(false);
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-k7", runtime: "muse", status: "pending_confirmation", resetsAt: new Date() });
    await db.insert(agentBindings).values({ id: "bnd_1", agentId: "agt_1", pairingCode: "MOSS-7K", status: "pending_confirmation" });
    await db.insert(agentCredentials).values({ id: "cred_1", agentId: "agt_1", bindingId: "bnd_1", kind: "bearer", hash: hash("key") });
    const principal = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "binding" })).ok).toBe(true);
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "world" })).ok).toBe(false);
    expect((await getBinding(principal, db)).ok).toBe(true);
    expect((await getHuman(principal, db)).ok).toBe(false);
    await db.update(agents).set({ status: "active" }).where(eq(agents.id, "agt_1"));
    await db.update(agentBindings).set({ status: "active" }).where(eq(agentBindings.id, "bnd_1"));
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "world" })).ok).toBe(true);
    await db.update(agentCredentials).set({ revokedAt: new Date() }).where(eq(agentCredentials.id, "cred_1"));
    expect((await authenticateAgent(null, db, { credential: "key", transport: "bearer", purpose: "world" })).ok).toBe(false);
  } finally { await client.close(); }
});
