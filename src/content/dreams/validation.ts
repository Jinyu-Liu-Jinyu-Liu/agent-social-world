import { z } from "zod";

/** Templates have exactly two substitution slots; source text is never interpreted as a template. */
export function validateDreamTemplates(value: unknown): string[] {
  const templates = z.array(z.string().min(1).max(100)).min(1).max(50).parse(value);
  for (const template of templates) {
    const slots = template.match(/\{\{[^{}]*\}\}/g) ?? [];
    if (slots.length !== 2 || !slots.includes("{{first}}") || !slots.includes("{{second}}") || /[{}]/.test(template.replace(/\{\{(?:first|second)\}\}/g, ""))) throw new Error("Dream template must contain exactly {{first}} and {{second}}");
  }
  return templates;
}
