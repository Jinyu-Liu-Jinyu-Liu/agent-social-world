import { afterEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { humans } from "../db/schema";
import { claimAgent, createAgentInvite } from "./identity";
import type { Db } from "./types";

afterEach(() => vi.unstubAllEnvs());
const owner = { kind: "human" as const, humanId: "hum_origin" };
const claim = { token: "A".repeat(43), transport: "bearer" as const, apiKey: "B".repeat(43), name: "Fox", species: "fox" as const, runtime: "other" as const, idempotencyKey: "claim_origin" };

test.each(["", "https://legacy.example"])("invite and claim share the configured production origin (override=%s)", async override => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_BASE_URL", override); vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: owner.humanId, email: "origin@example.test", passwordHash: "unused", publicName: "Owner", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const invite = await createAgentInvite(owner, db, { idempotencyKey: "invite_origin" });
    if (!invite.ok) throw Error(invite.error.code);
    expect(new URL(invite.value.inviteUrl).origin).toBe(override || "https://public.example");
    const joined = await claimAgent(null, db, { ...claim, token: new URL(invite.value.inviteUrl).pathname.split("/").at(-1)! });
    if (!joined.ok) throw Error(joined.error.code);
    for (const url of [joined.value.playUrl, joined.value.mcpUrl]) expect(new URL(url).origin).toBe(override || "https://public.example");
  } finally { await client.close(); }
});

test.each(["", "http://public.example", "https://user:pass@public.example", "https://public.example?token=bad"])("invalid production origin %s fails before storage access", async origin => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_BASE_URL", ""); vi.stubEnv("ASW_PUBLIC_ORIGIN", origin);
  const unavailable = { ok: false, error: { code: "temporarily_unavailable", retryable: true } };
  expect(await createAgentInvite(owner, {} as Db, { idempotencyKey: "invite_invalid" })).toMatchObject(unavailable);
  expect(await claimAgent(null, {} as Db, claim)).toMatchObject(unavailable);
});
