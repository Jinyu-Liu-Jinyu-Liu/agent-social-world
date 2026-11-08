import { z } from "zod";

// Notice copy is used in a scene notice; activity copy is included in 1,000-character summaries.
const noticeText = z.string().min(1).max(280);
const eventText = z.string().min(1).max(1000);
const label = z.string().min(1).max(80);
const translated = (schema: z.ZodString) => schema.refine(value => value.trim().length > 0, "Translation must not be blank").optional();

export const NoticeCopySchema = z.object({ startHour: z.number(), endHour: z.number(), message: noticeText, messageZh: translated(noticeText) }).passthrough();
export const EventCopySchema = z.object({ id: z.string(), text: eventText, textZh: translated(eventText), effect: z.string(), weight: z.number(), cooldown: z.number(), rarity: z.string(), periods: z.array(z.string()).optional(), seasons: z.array(z.string()).optional() }).passthrough();
const value = z.object({ id: z.string(), label, labelZh: translated(label) }).passthrough();
const group = z.object({ id: z.string(), label, labelZh: translated(label), values: z.array(value) }).passthrough();
export const QuestionnaireCopySchema = z.object({ fields: z.array(z.object({ id: z.string(), label, labelZh: translated(label), values: z.array(value).optional(), groups: z.array(group).optional() }).passthrough()) }).passthrough();

export function localizedCopy(english: string, chinese: string | undefined, language: string) {
  return language === "zh" ? chinese ?? english : english;
}
