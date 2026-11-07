import type { Principal } from "../../contracts";
import type { Db } from "./types";
const checks = new WeakMap<Principal, (db: Db) => Promise<boolean>>();
/** Proof callbacks originate only in credential/session authentication code. */
export function rememberPrincipal<T extends Principal>(principal: T, check: (db: Db) => Promise<boolean>): T { checks.set(principal, check); return principal; }
/** Plain principals are trusted in-process service callers, never request bodies. */
export async function revalidatePrincipal(principal: Principal, db: Db) { return checks.has(principal) ? checks.get(principal)!(db) : true; }
