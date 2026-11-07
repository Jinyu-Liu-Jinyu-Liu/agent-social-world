import { mkdirSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
const url = process.env.DATABASE_URL;
if (!url) mkdirSync("./.data", { recursive: true });
export default defineConfig({ schema: "./src/server/db/schema/index.ts", out: "./src/server/db/migrations", dialect: "postgresql", ...(url ? { dbCredentials: { url } } : { driver: "pglite" as const, dbCredentials: { url: "./.data/pglite" } }) });
