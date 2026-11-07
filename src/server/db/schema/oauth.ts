import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { agents, agentBindings, humans } from "./identity";
const time = (name: string) => timestamp(name, { withTimezone: true });

export const oauthClients = pgTable("oauth_clients", {
  id: text("id").primaryKey(), name: text("name").notNull(), redirectUris: jsonb("redirect_uris").$type<string[]>().notNull(),
  grantTypes: jsonb("grant_types").$type<string[]>().notNull(), registrationHash: text("registration_hash").unique(),
  createdAt: time("created_at").notNull().defaultNow(), metadataExpiresAt: time("metadata_expires_at"),
});
export const oauthConsents = pgTable("oauth_consents", {
  requestHash: text("request_hash").primaryKey(), csrfHash: text("csrf_hash").notNull(), sessionHash: text("session_hash").notNull(),
  humanId: text("human_id").notNull().references(() => humans.id), clientId: text("client_id").notNull().references(() => oauthClients.id),
  redirectUri: text("redirect_uri").notNull(), resource: text("resource").notNull(), challenge: text("challenge").notNull(),
  state: text("state"), scope: text("scope").notNull(), expiresAt: time("expires_at").notNull(), consumedAt: time("consumed_at"),
});
export const oauthGrants = pgTable("oauth_grants", {
  id: text("id").primaryKey(), clientId: text("client_id").notNull().references(() => oauthClients.id),
  agentId: text("agent_id").notNull().references(() => agents.id), bindingId: text("binding_id").notNull().references(() => agentBindings.id),
  resource: text("resource").notNull(), scope: text("scope").notNull(), expiresAt: time("expires_at").notNull(), revokedAt: time("revoked_at"),
}, t => [index("oauth_grants_agent_idx").on(t.agentId)]);
export const oauthCodes = pgTable("oauth_codes", {
  hash: text("hash").primaryKey(), grantId: text("grant_id").notNull().references(() => oauthGrants.id),
  redirectUri: text("redirect_uri").notNull(), challenge: text("challenge").notNull(), expiresAt: time("expires_at").notNull(), consumedAt: time("consumed_at"),
});
export const oauthAccessTokens = pgTable("oauth_access_tokens", {
  hash: text("hash").primaryKey(), grantId: text("grant_id").notNull().references(() => oauthGrants.id), expiresAt: time("expires_at").notNull(),
}, t => [index("oauth_access_grant_idx").on(t.grantId)]);
export const oauthRefreshTokens = pgTable("oauth_refresh_tokens", {
  hash: text("hash").primaryKey(), grantId: text("grant_id").notNull().references(() => oauthGrants.id),
  expiresAt: time("expires_at").notNull(), consumedAt: time("consumed_at"),
}, t => [index("oauth_refresh_grant_idx").on(t.grantId)]);
