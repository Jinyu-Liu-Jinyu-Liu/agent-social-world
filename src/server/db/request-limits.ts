import { sql } from "drizzle-orm";
import { checkRequestDeadline } from "../http/request-deadline";

// Fail lock contention quickly, before the SQL budget; reap abandoned transactions.
// These are per connection / transaction, never ALTER ROLE or server settings.
export const DATABASE_TIMEOUTS = { lock_timeout: 3000, statement_timeout: 8000, idle_in_transaction_session_timeout: 8000 } as const;
export const TRANSACTION_LIMITS_SQL = "SELECT " + Object.entries(DATABASE_TIMEOUTS).map(([name, ms]) => `set_config('${name}', '${ms}ms', true)`).join(", ");

/** Guard the driver's query boundary as well as COMMIT. A timed-out async task
 * may resume later, but must not write after its transaction has rolled back.
 * BEGIN and rollback are allowed so Drizzle can always release the connection.
 */
export function guardQueries<T extends { query: (...args: never[]) => unknown }>(client: T): T {
  const original = client.query;
  client.query = function (...args: never[]) {
    const input = args[0] as string | { text?: string; sql?: string } | undefined;
    const text = typeof input === "string" ? input : input?.text ?? input?.sql ?? "";
    try { if (!/^\s*(begin\b|rollback\b)/i.test(text)) checkRequestDeadline(); }
    catch (error) {
      const callback = args.at(-1);
      if (typeof callback === "function") { (callback as (error: unknown) => void)(error); return; }
      return Promise.reject(error);
    }
    return Reflect.apply(original, client, args);
  } as T["query"];
  return client;
}

/** Install once on the root DB; nested savepoints inherit SET LOCAL limits. */
export function limitTransactions<T extends { transaction: (...args: never[]) => unknown }>(db: T): T {
  const original = db.transaction;
  db.transaction = function (callback: (tx: { execute: (query: ReturnType<typeof sql.raw>) => Promise<unknown> }) => Promise<unknown>, ...args: never[]) {
    return Reflect.apply(original, db, [async (tx: Parameters<typeof callback>[0]) => {
      checkRequestDeadline();
      await tx.execute(sql.raw(TRANSACTION_LIMITS_SQL));
      const result = await callback(tx);
      checkRequestDeadline();
      return result;
    }, ...args]);
  } as T["transaction"];
  return db;
}
