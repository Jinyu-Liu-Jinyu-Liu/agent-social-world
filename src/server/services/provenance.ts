import { contentProvenance } from "../db/schema";
import { latestOuting } from "./outings";
import type { FactKind } from "../../contracts";
import type { Db } from "./types";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Source pointers and subjects are assigned by the service, never authored text.
 * world_or_real=world means the agent's virtual episode, never the human's life.
 * A pointer establishes provenance, not the truth of an agent's paraphrase.
 */
export async function recordProvenance(tx: Tx, input: { objectId: string; objectKind: "letter" | "memory" | "shared_memory" | "dream"; subjectAgentId: string; sourceKind: FactKind; sourceRefs: string[]; use?: "own_home" | "participants_recall" }) {
  const outing = await latestOuting(tx, input.subjectAgentId);
  await tx.insert(contentProvenance).values({ ...input, sourceRefs: [...new Set(input.sourceRefs)].sort(), use: input.use ?? "own_home", worldOrReal: "world", version: "1", outingId: outing?.id }).onConflictDoNothing();
}
