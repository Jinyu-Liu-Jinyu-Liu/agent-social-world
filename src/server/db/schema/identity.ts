// v0 by JL's worker; owner Ruize may revise via PR; migrations are generated only by the integrator
import { sql } from "drizzle-orm";
import { boolean, check, integer, pgTable, real, text, timestamp, unique } from "drizzle-orm/pg-core";

export const humans = pgTable("humans", {
  id: text("id").primaryKey(), email: text("email").notNull().unique(), emailVerified: boolean("email_verified").notNull().default(false), passwordHash: text("password_hash").notNull(),
  publicName: text("public_name").notNull(), latitude: real("latitude").notNull(), longitude: real("longitude").notNull(),
  adultAttestedAt: timestamp("adult_attested_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  placeLabel: text("place_label").notNull(), locationSet: boolean("location_set").notNull().default(true), timezone: text("timezone").notNull().default("America/New_York"),
  plazaRangeKm: real("plaza_range_km").notNull(), energyMax: integer("energy_max").notNull().default(10000),
  autoRestAtPercent: real("auto_rest_at_percent").default(20),
  spectatorLinesAllowed: boolean("spectator_lines_allowed").notNull().default(true),
  householdPublic: boolean("household_public").notNull().default(false),
}, t => [check("humans_coordinates", sql`${t.latitude} between -90 and 90 and ${t.longitude} between -180 and 180`)]);
export const humanSessions = pgTable("human_sessions", {
  tokenHash: text("token_hash").primaryKey(), humanId: text("human_id").notNull().references(() => humans.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const agents = pgTable("agents", {
  id: text("id").primaryKey(), ownerId: text("owner_id").notNull().references(() => humans.id),
  name: text("name").notNull(), species: text("species").notNull(), handle: text("handle").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  runtime: text("runtime").notNull(), status: text("status").notNull(),
  petLook: integer("pet_look"), appearancePromptPending: boolean("appearance_prompt_pending").notNull().default(false), resting: boolean("resting").notNull().default(false),
  wakeAllowed: boolean("wake_allowed").notNull().default(true),
  energyMax: integer("energy_max").notNull().default(10000), autoRestAtPercent: real("auto_rest_at_percent").default(20),
  energyCurrent: integer("energy_current").notNull().default(10000), energyReserved: integer("energy_reserved").notNull().default(0), energyRestUpdatedAt: timestamp("energy_rest_updated_at", { withTimezone: true }).notNull().defaultNow(),
  resetsAt: timestamp("resets_at", { withTimezone: true }).notNull(), locationArea: text("location_area").notNull().default("home"),
  locationSpot: text("location_spot"), homeRoom: text("home_room").default("living_room"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }), driverState: text("driver_state").notNull().default("idle"),
}, t => [check("agent_pet_look_bounds", sql`${t.petLook} is null or ${t.petLook} between 0 and 8`), check("agent_energy_bounds", sql`${t.energyMax} > 0 and ${t.energyCurrent} >= 0 and ${t.energyReserved} >= 0 and ${t.energyCurrent} + ${t.energyReserved} <= ${t.energyMax}`)]);
export const agentInvites = pgTable("agent_invites", {
  id: text("id").primaryKey(), tokenHash: text("token_hash").notNull().unique(), ownerId: text("owner_id").notNull().references(() => humans.id),
  agentId: text("agent_id").references(() => agents.id), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
});
export const agentBindings = pgTable("agent_bindings", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id), pairingCode: text("pairing_code").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull(), approvedAt: timestamp("approved_at", { withTimezone: true }),
});
export const agentCredentials = pgTable("agent_credentials", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id),
  bindingId: text("binding_id").notNull().references(() => agentBindings.id), kind: text("kind").notNull(),
  hash: text("hash").notNull().unique(), expiresAt: timestamp("expires_at", { withTimezone: true }), revokedAt: timestamp("revoked_at", { withTimezone: true }), lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

// Fixed-window counters shared by all server instances; keys contain only hashes.
export const abuseBudgets = pgTable("abuse_budgets", {
  key: text("key").primaryKey(), count: integer("count").notNull(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// OAuth state and onboarding handles are single-use capabilities; only their hashes are stored.
export const oauthStates = pgTable("oauth_states", {
  hash: text("hash").primaryKey(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const oauthPending = pgTable("oauth_pending", {
  hash: text("hash").primaryKey(), provider: text("provider").notNull(), subject: text("subject").notNull(),
  email: text("email").notNull(), name: text("name").notNull(), next: text("next").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const oauthIdentities = pgTable("oauth_identities", {
  id: text("id").primaryKey(), humanId: text("human_id").notNull().references(() => humans.id),
  provider: text("provider").notNull(), subject: text("subject").notNull(), email: text("email").notNull(),
}, t => [unique("oauth_provider_subject").on(t.provider, t.subject)]);
