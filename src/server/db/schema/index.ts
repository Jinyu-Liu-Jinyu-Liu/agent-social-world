// v0 by JL's worker; owner Ruize may revise via PR; migrations are generated only by the integrator
import { pgTable, text } from "drizzle-orm/pg-core";
export const systemMeta = pgTable("system_meta", { key: text("key").primaryKey(), value: text("value") });
export * from "./identity";
export * from "./world";
export * from "./activity-extra";
export * from "./home-extra";
export * from "./oauth";
export * from "./solo";
