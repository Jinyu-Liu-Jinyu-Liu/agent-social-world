// v0 by JL's worker; owner Ruize may revise via PR; migrations are generated only by the integrator
import { pgTable, text } from "drizzle-orm/pg-core";
export const systemMeta = pgTable("system_meta", { key: text("key").primaryKey(), value: text("value") });
export * from "./identity";
export * from "./world";
export * from "./activity-extra";
export * from "./home-extra";
export * from "./oauth";
export * from "./solo";

// Compact invalidation versions; keys contain an owner id and a fixed event kind.
export const liveVersions = pgTable("live_versions", { key: text("key").primaryKey(), version: text("version").notNull() });

export * from "./wake";

export * from "./disclosure";
export * from "./inventory";

export * from "./chat";

export * from "./phone";
export * from "./progress";
export * from "./coins";
export * from "./friend-invites";
export * from "./realtime";
export * from "./choreography";
export * from "./home-call";

export * from "./scene-slots";

export * from "./state-changes";
