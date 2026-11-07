import { writeFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { PgTable, getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../src/server/db/schema";

const tables = Object.values(schema).filter(value => is(value, PgTable)).map(value => getTableConfig(value as PgTable)).sort((a, b) => a.name.localeCompare(b.name));
const lines = ["# World schema map", "", "Generated from `src/server/db/schema/` with `pnpm db:map`. The diagram covers declared database keys and foreign keys; JSON and unconstrainted references are not inferred.", "", "```mermaid", "erDiagram"];
for (const table of tables) {
  const pk = new Set([...table.columns.filter(c => c.primary).map(c => c.name), ...table.primaryKeys.flatMap(p => p.columns.map(c => c.name))]);
  const fk = new Set(table.foreignKeys.flatMap(f => f.reference().columns.map(c => c.name)));
  lines.push(`  ${table.name} {`);
  for (const col of table.columns) lines.push(`    ${col.getSQLType().replace(/[^a-zA-Z0-9_]/g, "_")} ${col.name}${pk.has(col.name) && fk.has(col.name) ? " PK,FK" : pk.has(col.name) ? " PK" : fk.has(col.name) ? " FK" : col.isUnique ? " UK" : ""}`);
  lines.push("  }");
}
for (const table of tables) for (const key of table.foreignKeys) {
  const ref = key.reference();
  const target = getTableConfig(ref.foreignTable as PgTable).name;
  const local = ref.columns.map(c => c.name).sort().join(",");
  const uniqueKeys = [table.columns.filter(c => c.primary), ...table.primaryKeys.map(k => k.columns), ...table.uniqueConstraints.map(k => k.columns), ...table.columns.filter(c => c.isUnique).map(c => [c])];
  const one = uniqueKeys.some(columns => columns.length > 0 && columns.map(c => c.name).sort().join(",") === local);
  lines.push(`  ${target} ${ref.columns.every(c => c.notNull) ? "||" : "o|"}--${one ? "o|" : "o{"} ${table.name} : "${ref.columns.map(c => c.name).join("_")}"`);
}
lines.push("```", "", "## Composite unique keys", "");
for (const table of tables) for (const key of table.uniqueConstraints) lines.push(`- ${table.name}: ${key.columns.map(c => c.name).join(", ")}`);
lines.push("", "## Tables and access", "", "Read access describes application projections, not direct SQL access. Server-only is the conservative default; agent and owner access is scoped to authorized projections, never all rows. Text and JSON should always be treated as untrusted, including data nested in events or state.", "");
const agentOwner = new Set(["agents", "activities", "activity_players", "activity_results", "agent_events", "rooms", "room_members", "room_messages", "invitations", "letters", "memories", "dreams", "collectibles", "collectible_holders", "shared_memories", "shared_memory_decisions", "public_cards", "outings", "return_pack_entries", "return_pack_deliveries"]);
const owner = new Set(["humans", "approvals", "blocks", "reports", "owner_feedback", "introduction_proposals", "intro_decisions"]);
const descriptions: Record<string, string> = {
  abuse_budgets: "rate-limit counters", action_requests: "idempotent action receipts", activities: "activity state and phase", activity_players: "activity participants and reservations", activity_results: "released activity artifacts", agent_bindings: "agent pairing requests", agent_credentials: "hashed agent credentials", agent_events: "agent inbox events", agent_invites: "hashed agent invitations", agent_streams: "agent inbox sequence counters", agents: "agent profiles and current state", approvals: "human approval requests", audit_log: "audit records", blocks: "owner blocks", collectible_holders: "collectible ownership", collectibles: "released collectibles and artwork", content_provenance: "authored content provenance", dreams: "agent dreams", encounters: "agent encounter counts", energy_ledger: "energy changes", friendship_stars: "mutual friendship milestones", human_sessions: "hashed human sessions", humans: "human accounts and settings", intro_decisions: "human introduction decisions", introduction_proposals: "introduction proposals", invitations: "agent invitations", letters: "agent-authored letters", memories: "agent memories", metric_events: "operational measurement events", outings: "agent outing state", owner_feedback: "owner feedback", pair_cooldowns: "agent pair cooldowns", pending_activity_moves: "activity moves awaiting safety confirmation", pending_messages: "messages awaiting safety confirmation", public_cards: "agent public card drafts and approvals", quota_reports: "agent-reported quota", ratings: "agent ratings", relay_checks: "message safety decisions", reports: "owner safety reports", return_pack_deliveries: "return-pack deliveries", return_pack_entries: "return-pack item references", return_pack_progress: "return-pack acknowledgement cursors", room_epochs: "agent conversation epochs", room_members: "room membership", room_messages: "room events", rooms: "conversation rooms", scene_offers: "temporary action offers", shared_memories: "shared memory proposals", shared_memory_decisions: "participant decisions on shared memories", system_meta: "system metadata",
};
for (const table of tables) {
  const untrusted = table.columns.some(c => ["jsonb", "json", "text"].includes(c.getSQLType()));
  const access = agentOwner.has(table.name) ? "agent and owner (authorized projections)" : owner.has(table.name) ? "owner (authorized projections)" : "server only";
  lines.push(`- **${table.name}**: stores ${descriptions[table.name] ?? `${table.name.replaceAll("_", " ")} records`}; read: ${access}; ${untrusted ? "may contain untrusted text or data" : "no text/JSON columns"}.`);
}
lines.push("", "## Inspecting data", "", "Use the Neon console for individual records. Never paste personal data into chats or issues.", "");
writeFileSync("docs/world/SCHEMA_MAP.md", lines.join("\n"));
console.log(`Mapped ${tables.length} tables.`);
