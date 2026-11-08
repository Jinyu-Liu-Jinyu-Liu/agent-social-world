import { z } from "zod";
import catalog from "../content/profile/questionnaire.json";
import { CityLocationSchema } from "./accounts";

export const DisclosureLevelSchema = z.enum(["card", "visit", "matching", "off"]);
export type DisclosureLevel = z.infer<typeof DisclosureLevelSchema>;
const ValueSchema = z.array(z.string().min(1).max(80)).max(10);
export const DisclosureEntrySchema = z.object({ value: ValueSchema, level: DisclosureLevelSchema, preferNotToSay: z.boolean() }).strict();
export const DisclosureFieldsSchema = z.record(z.string(), DisclosureEntrySchema).superRefine((fields, ctx) => {
  for (const [id, entry] of Object.entries(fields)) {
    const field = catalog.fields.find(item => item.id === id);
    if (!field) { ctx.addIssue({ code: "custom", message: `Unknown field: ${id}` }); continue; }
    const options = [...("values" in field && field.values ? field.values : []), ...("groups" in field && field.groups ? field.groups.flatMap(group => group.values) : [])];
    if ((field.maximumLevel === "visit" && entry.level === "card") || (entry.preferNotToSay && (entry.value.length > 0 || entry.level !== "off")) || (entry.level === "off" && entry.value.length > 0) || (!field.multiple && entry.value.length > 1) || (id === "interests" && entry.value.length > 10) || new Set(entry.value).size !== entry.value.length || (options.length > 0 && entry.value.some(value => !options.some(option => option.id === value)))) ctx.addIssue({ code: "custom", message: `Invalid field: ${id}` });
  }
});
export type DisclosureFields = z.infer<typeof DisclosureFieldsSchema>;
const SuggestionSchema = z.object({ value: ValueSchema.min(1), reason: z.string().trim().min(1).max(140) }).strict();
export const DisclosureProposalSchema = z.record(z.string(), SuggestionSchema).superRefine((fields, ctx) => {
  if (!Object.keys(fields).length || Object.keys(fields).length > catalog.fields.length) ctx.addIssue({ code: "custom", message: "A proposal needs at least one field" });
  for (const [id, suggestion] of Object.entries(fields)) {
    const field = catalog.fields.find(item => item.id === id);
    const options = field ? [...("values" in field && field.values ? field.values : []), ...("groups" in field && field.groups ? field.groups.flatMap(group => group.values) : [])] : [];
    if (!field || !field.agentMayPropose || (!field.multiple && suggestion.value.length > 1) || new Set(suggestion.value).size !== suggestion.value.length || suggestion.value.some(value => !options.some(option => option.id === value))) ctx.addIssue({ code: "custom", message: `Invalid suggestion: ${id}` });
  }
});
export type DisclosureProposal = z.infer<typeof DisclosureProposalSchema>;
export const DisclosureViewSchema = z.object({ version: z.number().int().nonnegative(), confirmedAt: z.string().nullable(), fields: DisclosureFieldsSchema, proposal: DisclosureProposalSchema.nullable(), cityProposal: CityLocationSchema.optional() }).strict();
export type DisclosureView = z.infer<typeof DisclosureViewSchema>;
export const DisclosureConfirmSchema = z.object({ expectedVersion: z.number().int().nonnegative(), fields: DisclosureFieldsSchema, cardText: z.object({ expectedVersion: z.number().int().positive(), bio: z.string().max(280), lookingFor: z.string().max(140) }).strict().optional() }).strict();
export const DisclosureProjectionSchema = z.record(z.string(), z.array(z.string().max(80)).max(10));
export type DisclosureProjection = z.infer<typeof DisclosureProjectionSchema>;
