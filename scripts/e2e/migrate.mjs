import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
if (!process.env.PGLITE_DATA_DIR?.includes('/.e2e/')) throw new Error('PGLITE_DATA_DIR must be inside .e2e');
const client = new PGlite(process.env.PGLITE_DATA_DIR);
try { await migrate(drizzle(client), { migrationsFolder: './src/server/db/migrations' }); }
finally { await client.close(); }
