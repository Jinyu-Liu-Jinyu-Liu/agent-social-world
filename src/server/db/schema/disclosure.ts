import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";

export const ownerDisclosures = pgTable("owner_disclosures", {
  agentId: text("agent_id").primaryKey().references(() => agents.id, { onDelete: "cascade" }),
  version: integer("version").notNull().default(0),
  fields: jsonb("fields").notNull().default({}),
  proposal: jsonb("proposal"),
  cityProposal: jsonb("city_proposal"),
  lastProposedAt: timestamp("last_proposed_at", { withTimezone: true }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});
