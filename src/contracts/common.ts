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
