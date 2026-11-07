import { ArmorAccessTokenError } from "./model-armor";

// Each dependency gets at most two seconds; the enclosing check has its own
// shorter-or-equal six-second budget. Race even uncooperative implementations.
export async function armorCall<T>(parent: AbortSignal, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  const expired = new Promise<never>((_, reject) => {
    const stop = () => { controller.abort(); reject(new ArmorAccessTokenError("model_armor_timeout", true)); };
    abort = stop;
    parent.addEventListener("abort", stop, { once: true });
    if (parent.aborted) stop();
    else timer = setTimeout(stop, 2000);
  });
  try { return await Promise.race([Promise.resolve().then(() => { controller.signal.throwIfAborted(); return operation(controller.signal); }), expired]); }
  finally { clearTimeout(timer); if (abort) parent.removeEventListener("abort", abort); }
}
