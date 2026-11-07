import { mkdirSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
const url = process.env.DATABASE_URL;
const pgliteDir = process.env.PGLITE_DATA_DIR || "./.data/pglite";
if (!url) mkdirSync(pgliteDir.replace(/\/[^/]*$/, "") || ".", { recursive: true });
export default defineConfig({ schema: "./src/server/db/schema/index.ts", out: "./src/server/db/migrations", dialect: "postgresql", ...(url ? { dbCredentials: { url } } : { driver: "pglite" as const, dbCredentials: { url: pgliteDir } }) });
