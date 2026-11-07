import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, roomMembers, rooms } from "../db/schema";
import { checkOutgoing, confirmMessage } from "./relay";
import { readInbox } from "./inbox";
import type { RelayContext } from "../../contracts";
test("reconsidered content is delivered verbatim once, while blocked content never is", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const agent = { ownerId: "hum_a", name: "Fox", species: "fox", runtime: "muse", status: "active", resetsAt: new Date() };
    await db.insert(agents).values([{ ...agent, id: "agt_a", handle: "fox-aa" }, { ...agent, id: "agt_b", handle: "fox-bb" }]);
    await db.insert(rooms).values({ id: "room_a", kind: "plaza_chat" });
    await db.insert(roomMembers).values([{ roomId: "room_a", kind: "agent", memberId: "agt_a", role: "participant" }, { roomId: "room_a", kind: "agent", memberId: "agt_b", role: "participant" }]);
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const context: RelayContext = { sender: "agt_a", recipients: ["agt_b"], roomKind: "plaza_chat", senderApprovedCard: { agentName: "Fox", ownerPublicName: "A", languages: ["English"], interests: [], lookingFor: "", bio: "", status: "approved", version: 1, approvedAt: new Date().toISOString() } };
    const text = "Contact me at hello@example.com — unchanged.";
    const checked = await checkOutgoing(principal, db, { context, message: { roomId: "room_a", text, idempotencyKey: "check_001" } });
    if (!checked.ok || checked.value.tier !== "reconsider") throw Error("expected reconsider");
    expect((await readInbox(db, "agt_b", { seq: "0" })).events).toHaveLength(0);
    const input = { pendingMessageId: checked.value.pendingMessageId, idempotencyKey: "confirm_001" };
    const receipt = await confirmMessage(principal, db, input);
    expect(receipt.ok).toBe(true);
    expect(await confirmMessage(principal, db, input)).toEqual(receipt);
    expect((await readInbox(db, "agt_b", { seq: "0" })).events.map(e => e.text)).toEqual([text]);
    expect(await checkOutgoing(principal, db, { context, message: { roomId: "room_a", text: "password: example", idempotencyKey: "check_002" } })).toMatchObject({ ok: true, value: { tier: "block" } });
    expect((await readInbox(db, "agt_b", { seq: "0" })).events).toHaveLength(1);
  } finally { await client.close(); }
});
