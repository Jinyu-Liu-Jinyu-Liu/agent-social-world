import { AsyncLocalStorage } from "node:async_hooks";

export const requestOidc = new AsyncLocalStorage<string>();
/** Vercel injects the federation token into the request in its runtime. */
export function withRequestOidc<T>(request: Request, operation: () => T): T {
  const token = process.env.VERCEL === "1" ? request.headers.get("x-vercel-oidc-token") : null;
  return token ? requestOidc.run(token, operation) : operation();
}
