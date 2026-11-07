import { z } from "zod";

export const passphraseError = "Provide a nonempty phrase and an optional question, each at most 140 characters on one line.";
const schema = z.object({ line: z.string().trim().min(1).max(140).regex(/^[^\r\n]+$/), openQuestion: z.string().trim().max(140).regex(/^[^\r\n]*$/).optional() }).strict();

export function parsePassphrase(text: string) {
  let value: unknown;
  try { value = JSON.parse(text); } catch { value = undefined; }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    if ("question" in object && !("openQuestion" in object)) {
      const { question, ...rest } = object;
      value = { ...rest, openQuestion: question };
    }
  } else {
    const separator = / \| |\r\n|\r|\n/.exec(text);
    value = separator ? { line: text.slice(0, separator.index), openQuestion: text.slice(separator.index + separator[0].length) } : { line: text };
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(passphraseError);
  return { line: parsed.data.line, ...(parsed.data.openQuestion ? { openQuestion: parsed.data.openQuestion } : {}) };
}
