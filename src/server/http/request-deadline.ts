import { AsyncLocalStorage } from "node:async_hooks";

// Leave five seconds for MCP serialization/transport and thirty for platform cleanup.
export const ACTION_DEADLINE_MS = 25_000;
export const MCP_DEADLINE_MS = 30_000;
type Deadline = { expiresAt: number; expired: boolean };
const deadlines = new AsyncLocalStorage<Deadline>();
export class RequestDeadlineError extends Error {
  constructor() { super("Request deadline exceeded"); }
}
export function checkRequestDeadline() {
  const deadline = deadlines.getStore();
  if (deadline && (deadline.expired || Date.now() >= deadline.expiresAt)) throw new RequestDeadlineError();
}
export async function withRequestDeadline<T>(operation: () => Promise<T>, timeoutMs = ACTION_DEADLINE_MS): Promise<T> {
  const parent = deadlines.getStore();
  const deadline = { expiresAt: Math.min(Date.now() + timeoutMs, parent?.expiresAt ?? Infinity), expired: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await deadlines.run(deadline, () => Promise.race([
      Promise.resolve().then(() => { checkRequestDeadline(); return operation(); }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => { deadline.expired = true; reject(new RequestDeadlineError()); }, Math.max(0, deadline.expiresAt - Date.now()));
      }),
    ]));
  } finally { clearTimeout(timer); }
}
export function isRequestTimeout(error: unknown): boolean {
  // Drizzle wraps PostgreSQL errors in a query error; never expose SQL/parameters.
  const seen = new Set<unknown>();
  while (error && typeof error === "object" && !seen.has(error)) {
    if (error instanceof RequestDeadlineError) return true;
    seen.add(error);
    const current = error as { code?: string; message?: string; cause?: unknown };
    if (["Query read timeout", "Connection terminated due to connection timeout", "timeout exceeded when trying to connect"].includes(current.message ?? "")) return true;
    if (["55P03", "57014", "25P03", "40P01"].includes(current.code ?? "")) return true;
    error = current.cause;
  }
  return false;
}
