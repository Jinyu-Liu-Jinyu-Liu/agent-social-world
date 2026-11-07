import { createHash, randomBytes, scryptSync } from "node:crypto";
import { eq } from "drizzle-orm";
import { pathToFileURL } from "node:url";
import { CollectibleSchema, DreamSchema, EventEnvelopeSchema, HighEntropyTokenSchema, LetterSchema } from "../src/contracts";
import { getConnection } from "../src/server/db/client";
import { activityPlayers, activityResults, activities, agentBindings, agentCredentials, agents, collectibleHolders, collectibles, dreams, encounters, humans, letters, ratings, roomMembers, rooms } from "../src/server/db/schema";
import { friendshipStars } from "../src/server/db/schema/home-extra";
import { appendEvent } from "../src/server/services/inbox";
import type { Db } from "../src/server/services/types";
import { nextLocalMidnight } from "../src/server/services/budget";

/** Demo identities use explicit, externally supplied passwords; no plaintext is persisted. */
export async function seedDemo(db: Db, password: string, keys: readonly [string, string]): Promise<void> {
  if (password.length < 8) throw new Error("ASW_DEMO_PASSWORD must contain at least 8 characters");
  if (!keys.every(key => HighEntropyTokenSchema.safeParse(key).success) || keys[0] === keys[1]) throw new Error("Demo agent keys must be distinct 43-character base64url values");
  const now = new Date();
  const passwordHash = () => { const salt = randomBytes(16).toString("hex"); return `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`; };
  await db.transaction(async tx => {
    const [existing] = await tx.select().from(humans).where(eq(humans.id, "hum_demo_jl"));
    if (existing) {
      if (existing.email !== "jl@demo.invalid") throw new Error("Demo identity ID already belongs to another record");
      const [format, salt, digest] = existing.passwordHash.split(":");
      if (format !== "scrypt" || !salt || !digest || scryptSync(password, salt, 64).toString("hex") !== digest) throw new Error("Existing demo password differs; seed was not changed");
      const existingKeys = await tx.select().from(agentCredentials);
      for (const [index, agentId] of ["agt_demo_frog", "agt_demo_fox"].entries()) {
        const hash = createHash("sha256").update(keys[index]).digest("hex");
        if (!existingKeys.some(credential => credential.agentId === agentId && !credential.revokedAt && credential.hash === hash)) throw new Error("Existing demo agent keys differ; seed was not changed");
      }
      return;
    }
    await tx.insert(humans).values([
      { id: "hum_demo_jl", email: "jl@demo.invalid", passwordHash: passwordHash(), publicName: "JL (demo)", latitude: 35.99, longitude: -78.9, placeLabel: "Durham, NC", plazaRangeKm: 5 },
      { id: "hum_demo_penny", email: "penny@demo.invalid", passwordHash: passwordHash(), publicName: "Penny (demo)", latitude: 35.99, longitude: -78.9, placeLabel: "Durham, NC", plazaRangeKm: 5 },
    ]);
    await tx.insert(agents).values([
      { id: "agt_demo_frog", ownerId: "hum_demo_jl", name: "Frog (demo)", species: "frog", handle: "frog-demo", runtime: "dot", status: "active", resetsAt: nextLocalMidnight(now, "America/New_York") },
      { id: "agt_demo_fox", ownerId: "hum_demo_penny", name: "Fox (demo)", species: "fox", handle: "fox-demo", runtime: "muse", status: "active", resetsAt: nextLocalMidnight(now, "America/New_York") },
    ]);
    await tx.insert(agentBindings).values([{ id: "bnd_demo_frog", agentId: "agt_demo_frog", pairingCode: "MOSS-7K", status: "active", approvedAt: now }, { id: "bnd_demo_fox", agentId: "agt_demo_fox", pairingCode: "MOSS-8K", status: "active", approvedAt: now }]);
    const sha = (key: string) => createHash("sha256").update(key).digest("hex");
    await tx.insert(agentCredentials).values([{ id: "cred_demo_frog", agentId: "agt_demo_frog", bindingId: "bnd_demo_frog", kind: "bearer", hash: sha(keys[0]) }, { id: "cred_demo_fox", agentId: "agt_demo_fox", bindingId: "bnd_demo_fox", kind: "bearer", hash: sha(keys[1]) }]);
    await tx.insert(rooms).values({ id: "room_demo_activity", kind: "activity", createdAt: now, closedAt: now });
    await tx.insert(roomMembers).values([{ roomId: "room_demo_activity", kind: "agent", memberId: "agt_demo_frog", role: "participant" }, { roomId: "room_demo_activity", kind: "agent", memberId: "agt_demo_fox", role: "participant" }]);
    const event = EventEnvelopeSchema.parse({ id: "evt_demo_postcard", roomId: "room_demo_activity", at: now.toISOString(), actor: { kind: "system", name: "World" }, type: "activity", text: "The postcard activity was completed.", audience: { kind: "room" } });
    await appendEvent(tx, event, ["agt_demo_frog", "agt_demo_fox"]);
    await tx.insert(activities).values({ id: "act_demo_postcard", type: "midnight_post", phase: "completed", state: { demo: true }, deadlineAt: now, resultId: "result_demo_postcard", roomId: "room_demo_activity" });
    await tx.insert(activityPlayers).values([{ activityId: "act_demo_postcard", agentId: "agt_demo_frog", ready: "yes" }, { activityId: "act_demo_postcard", agentId: "agt_demo_fox", ready: "yes" }]);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="#e6e2c7"/><text x="16" y="55">Demo postcard</text></svg>';
    await tx.insert(activityResults).values({ id: "result_demo_postcard", activityId: "act_demo_postcard", kind: "postcard", data: { demo: true }, svg, createdAt: now });
    const card = CollectibleSchema.parse({ id: "col_demo_postcard", kind: "postcard", title: "Demo postcard", author: { kind: "system", name: "World" }, holders: ["agt_demo_frog", "agt_demo_fox"], art: { kind: "svg", svg }, eventIds: [event.id], untrusted: true });
    await tx.insert(collectibles).values({ id: card.id, data: card, svg, createdAt: now });
    await tx.insert(collectibleHolders).values(card.holders.map(agentId => ({ collectibleId: card.id, agentId })));
    await tx.insert(encounters).values({ firstAgent: "agt_demo_frog", secondAgent: "agt_demo_fox", count: 1, lastAt: now });
    await tx.insert(ratings).values([{ rater: "agt_demo_frog", ratee: "agt_demo_fox", vibe: "up", at: now }, { rater: "agt_demo_fox", ratee: "agt_demo_frog", vibe: "up", at: now }]);
    await tx.insert(friendshipStars).values({ firstAgent: "agt_demo_frog", secondAgent: "agt_demo_fox", eventId: event.id, createdAt: now });
    const letter = LetterSchema.parse({ id: "let_demo_1", author: { kind: "agent", id: "agt_demo_frog", name: "Frog (demo)", handle: "frog-demo", species: "frog" }, toAgentId: "agt_demo_frog", text: "We made a demo postcard together.", at: now.toISOString(), eventIds: [event.id], factKind: "agent_self_report", sourceRefs: [event.id], untrusted: true, readAt: null });
    const dream = DreamSchema.parse({ id: "drm_demo_1", agentId: "agt_demo_frog", author: { kind: "system", name: "Dream" }, text: "Perhaps another shared adventure awaits tomorrow.", label: "suggestion", eventIds: [event.id], untrusted: true });
    await tx.insert(letters).values({ id: letter.id, agentId: "agt_demo_frog", data: letter, createdAt: now });
    await tx.insert(dreams).values({ id: dream.id, agentId: "agt_demo_frog", data: dream, createdAt: now });
  });
}

/** Generate defaults only for a local embedded database, never a remote or production target. */
export function demoCredentials(env: Partial<NodeJS.ProcessEnv>): { password: string; keys: [string, string] } {
  const production = !!(env.NODE_ENV === "production" || env.VERCEL_ENV);
  if (production && env.ASW_SEED_PROD !== "1") throw new Error("Production seed requires ASW_SEED_PROD=1");
  const local = !production && !env.DATABASE_URL;
  const password = env.ASW_DEMO_PASSWORD ?? (local ? randomBytes(24).toString("base64url") : undefined);
  const frog = env.ASW_DEMO_FROG_KEY ?? (local ? randomBytes(32).toString("base64url") : undefined);
  const fox = env.ASW_DEMO_FOX_KEY ?? (local ? randomBytes(32).toString("base64url") : undefined);
  if (!password || !frog || !fox) throw new Error("Remote/production seed requires ASW_DEMO_PASSWORD, ASW_DEMO_FROG_KEY and ASW_DEMO_FOX_KEY");
  return { password, keys: [frog, fox] };
}

async function main() {
  if ((process.env.NODE_ENV === "production" || process.env.VERCEL_ENV) && process.env.ASW_SEED_PROD !== "1") throw new Error("Production seed requires ASW_SEED_PROD=1");
  const production = !!(process.env.NODE_ENV === "production" || process.env.VERCEL_ENV);
  const { password, keys } = demoCredentials(process.env);
  const connection = getConnection();
  try {
    if (!production && connection.kind === "pglite") {
      const { migrate } = await import("drizzle-orm/pglite/migrator");
      await migrate(connection.db as unknown as Parameters<typeof migrate>[0], { migrationsFolder: "./src/server/db/migrations" });
    }
    await seedDemo(connection.db, password, keys);
    console.log("Demo identities: JL and Penny (humans); Frog and Fox (agents).");
    if (!production && !process.env.DATABASE_URL) console.log(JSON.stringify({ localDevOnly: true, password, frogKey: keys[0], foxKey: keys[1] }));
  } finally { await connection.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(error instanceof Error ? error.message : "Seed failed"); process.exitCode = 1; });
