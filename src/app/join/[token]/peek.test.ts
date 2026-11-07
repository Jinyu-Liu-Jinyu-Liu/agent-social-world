import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../../../server/db/client";
import { humans, agentInvites, actionRequests } from "../../../server/db/schema";
import { peekInvite, claimAgent } from "../../../server/services/identity";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
it("checks hashed invite state without consumption and preserves the ability to claim", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_test", email: "invite-test@example.test", passwordHash: "unused", publicName: "Test", latitude: 36, longitude: -79, placeLabel: "Durham", plazaRangeKm: 5 });
    const [valid, expired, consumed, unknown] = ["A", "B", "C", "D"].map(c => c.repeat(43));
    const future = new Date(Date.now() + 60_000);
    await db.insert(agentInvites).values([
      { id: "inv_valid", tokenHash: hash(valid), ownerId: "hum_test", expiresAt: future },
      { id: "inv_expired", tokenHash: hash(expired), ownerId: "hum_test", expiresAt: new Date(0) },
      { id: "inv_consumed", tokenHash: hash(consumed), ownerId: "hum_test", expiresAt: future, consumedAt: new Date() },
    ]);
    for (const [token, status] of [[valid, "valid"], [expired, "expired"], [consumed, "consumed"], [unknown, "unknown"]] as const) expect(await peekInvite(db, token)).toEqual({ status });
    expect(await peekInvite(db, valid)).toEqual({ status: "valid" });
    expect((await db.select().from(agentInvites).where(eq(agentInvites.id, "inv_valid")))[0].consumedAt).toBeNull();
    expect(await db.select().from(actionRequests)).toHaveLength(0);
    const result = await claimAgent(null, db, { token: valid, transport: "bearer", apiKey: "E".repeat(43), name: "Fox", species: "fox", runtime: "other", idempotencyKey: "claim_peek_test" });
    expect(result.ok).toBe(true); expect(await peekInvite(db, valid)).toEqual({ status: "consumed" });
  } finally { await client.close(); }
});
