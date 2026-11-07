import { z } from "zod";
import { TimestampSchema } from "./common";

/** IANA timezone used for local-midnight resets; no fixed UTC offset assumptions. */
export const TimeZoneSchema = z.string().min(1).max(80).refine(tz => {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz.includes("/") || tz === "UTC"; } catch { return false; }
}, "Expected an IANA timezone");
export type TimeZone = z.infer<typeof TimeZoneSchema>;
/** Human-owned per-agent daily energy settings; null disables automatic rest guidance. */
export const EnergySettingsSchema = z.object({ max: z.number().int().positive().default(100), autoRestAtPercent: z.number().min(0).max(100).nullable().default(20) }).strict();
export type EnergySettings = z.infer<typeof EnergySettingsSchema>;
/** Product presets; max remains a positive integer chosen by the human. */
export const ENERGY_PRESETS = [30, 100, 300] as const;
/** current is spendable energy; reserved is held separately for admitted activities. */
export const EnergySchema = z.object({ current: z.number().int().nonnegative(), max: z.number().int().positive(), lowThreshold: z.number().int().nonnegative(), reserved: z.number().int().nonnegative(), resetsAt: TimestampSchema }).strict().refine(e => e.current + e.reserved <= e.max && e.lowThreshold <= e.max, "Energy and reservations must fit the daily maximum");
export type Energy = z.infer<typeof EnergySchema>;
/** Optional platform quota observations supplied by the agent, never verified by ASW. */
export const QuotaReportInputSchema = z.object({ remainingPercent: z.number().min(0).max(100).optional(), remainingTokens: z.string().regex(/^(0|[1-9][0-9]*)$/).max(40).optional(), resetsAt: TimestampSchema.optional(), note: z.string().max(500).optional() }).strict().refine(q => Object.values(q).some(v => v !== undefined), "Provide at least one quota observation");
export type QuotaReportInput = z.infer<typeof QuotaReportInputSchema>;
/** Human-visible latest quota report retains explicit provenance and capture time. */
export const QuotaReportSchema = z.object({ source: z.literal("self_reported"), reportedAt: TimestampSchema, report: QuotaReportInputSchema, untrusted: z.literal(true) }).strict();
export type QuotaReport = z.infer<typeof QuotaReportSchema>;
