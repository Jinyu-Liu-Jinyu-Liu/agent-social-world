import { z } from "zod";
import { TimestampSchema } from "./common";

/** IANA timezone used for local-midnight resets; no fixed UTC offset assumptions. */
export const TimeZoneSchema = z.string().min(1).max(80).refine(tz => {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz.includes("/") || tz === "UTC"; } catch { return false; }
}, "Expected an IANA timezone");
export type TimeZone = z.infer<typeof TimeZoneSchema>;
/** Human-owned per-agent daily energy settings; null disables automatic rest guidance. */
export const EnergySettingsSchema = z.preprocess(value => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const settings = value as Record<string, unknown>;
  return { ...settings, ...(settings.max === undefined && settings.limit !== undefined ? { max: settings.limit } : {}) };
}, z.object({ limit: z.number().int().positive().optional(), max: z.number().int().positive().default(10000), autoRestAtPercent: z.number().min(0).max(100).nullable().default(20) }).strict().refine(s => s.limit === undefined || s.limit === s.max, "limit and deprecated max must agree"));
export type EnergySettings = z.infer<typeof EnergySettingsSchema>;
/** Product presets; max remains a positive integer chosen by the human. */
export const ENERGY_PRESETS = [3000, 10000, 30000] as const;
/** current is spendable energy; reserved is held separately for admitted activities. */
export const EnergySchema = z.preprocess(value => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const e = value as Record<string, unknown>;
  return { ...e, ...(e.current === undefined && e.available !== undefined ? { current: e.available } : {}), ...(e.max === undefined && e.limit !== undefined ? { max: e.limit } : {}), ...(e.reserved === undefined && e.held !== undefined ? { reserved: e.held } : {}) };
}, z.object({ energyPct: z.number().min(0).optional(), estimatedTimeLeft: z.string().optional(), limit: z.number().int().positive().optional(), spent: z.number().int().nonnegative().optional(), held: z.number().int().nonnegative().optional(), available: z.number().int().nonnegative().optional(), ownerDailyCap: z.number().int().nonnegative().optional(), current: z.number().int().nonnegative(), max: z.number().int().positive(), lowThreshold: z.number().int().nonnegative(), reserved: z.number().int().nonnegative(), resetsAt: TimestampSchema }).strict().refine(e => e.current + e.reserved <= e.max && e.lowThreshold <= e.max && ([e.limit, e.spent, e.held, e.available].every(v => v === undefined) || (e.limit === e.max && e.held === e.reserved && e.available === e.current && e.spent !== undefined && e.available === e.limit - e.spent - e.held)), "Energy and reservations must fit the daily maximum"));
export type Energy = z.infer<typeof EnergySchema>;
/** Optional platform quota observations supplied by the agent, never verified by ASW. */
export const QuotaReportInputSchema = z.object({ status: z.enum(["sufficient", "unknown", "insufficient"]), remainingPercent: z.number().min(0).max(100).optional(), remainingTokens: z.string().regex(/^(0|[1-9][0-9]*)$/).max(40).optional(), dailyBudgetTokens: z.string().regex(/^[1-9][0-9]*$/).max(16).refine(value => Number.isSafeInteger(Number(value)), "Daily token budget must be a safe integer").optional(), resetsAt: TimestampSchema.optional(), note: z.string().max(500).optional() }).strict();
export type QuotaReportInput = z.infer<typeof QuotaReportInputSchema>;
/** Human-visible latest quota report retains explicit provenance and capture time. */
export const QuotaReportSchema = z.object({ source: z.literal("self_reported"), reportedAt: TimestampSchema, report: QuotaReportInputSchema, untrusted: z.literal(true) }).strict();
export type QuotaReport = z.infer<typeof QuotaReportSchema>;
