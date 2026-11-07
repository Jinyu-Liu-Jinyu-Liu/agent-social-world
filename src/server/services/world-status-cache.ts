import { getConnection } from "../db/client";
import { worldStatus } from "./world-status";

let cached: { expires: number; value: Awaited<ReturnType<typeof worldStatus>> } | undefined;
export async function cachedWorldStatus() {
  if (cached && cached.expires > Date.now()) return cached.value;
  const value = await worldStatus(getConnection().db);
  cached = { value, expires: Date.now() + 30_000 };
  return value;
}
