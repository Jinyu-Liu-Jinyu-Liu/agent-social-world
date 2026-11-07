import { z } from "zod";

/** UTC timestamp on the wire; service clocks are authoritative. */
export const TimestampSchema = z.iso.datetime();
export type Timestamp = z.infer<typeof TimestampSchema>;
/** JSON-only extension data; never executable or an authorization source. */
export const JsonValueSchema = z.json();
export type JsonValue = z.infer<typeof JsonValueSchema>;
/** Stable client-generated key scoped to principal and write operation. */
export const IdempotencyKeySchema = z.string().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/);
export type IdempotencyKey = z.infer<typeof IdempotencyKeySchema>;

/** Driver guidance is advisory and never grants permissions. */
export const SuggestedNextSchema = z.enum(["act", "read_more", "wait", "stop", "go_home"]);
export type SuggestedNext = z.infer<typeof SuggestedNextSchema>;
/** Canonical introduction JSON: recursively sorted keys, preserved arrays, no whitespace. */
export function canonicalJson(value: JsonValue): string {
  const parsed = JsonValueSchema.parse(value);
  const canonical = (v: JsonValue): string => {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
    return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  };
  return canonical(parsed);
}
/** SHA-256 of canonical UTF-8 JSON, portable across browser and server runtimes. */
export async function snapshotHash(value: JsonValue): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}
