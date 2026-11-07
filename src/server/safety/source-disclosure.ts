/** Server-resolved current grants only. Never populate these from agent-authored
 * sourceRefs, text, model output or classifier results. Principals are namespaced
 * (agent:ID / human:ID), so owning an agent never implies transcript access.
 */
export interface DisclosureSource {
  id: string;
  readers: readonly string[];
  shareWith: readonly string[];
  ancestors: readonly string[];
}
type DisclosureResult = { allowed: true } | { allowed: false; reasonCode: "source_disclosure_denied" };

/** Every derived memory/letter retains its ancestors' restrictions. This helper
 * does not discover undeclared sources or infer that a paraphrase is original.
 * Re-resolve grants and call again in the final delivery transaction.
 */
export function authorizeDisclosure(input: { sender: string; recipients: readonly string[]; sourceIds: readonly string[]; sources: readonly DisclosureSource[] }): DisclosureResult {
  const denied = { allowed: false, reasonCode: "source_disclosure_denied" } as const;
  const principal = (value: string) => /^(agent|human):[A-Za-z0-9_-]+$/.test(value);
  if (!principal(input.sender) || !input.recipients.length || !input.recipients.every(principal) || new Set(input.recipients).size !== input.recipients.length) return denied;
  const sources = new Map(input.sources.map(source => [source.id, source]));
  if (sources.size !== input.sources.length) return denied;
  const visiting = new Set<string>(), checked = new Set<string>();
  function permitted(id: string): boolean {
    if (checked.has(id)) return true;
    const source = sources.get(id);
    if (!source || visiting.has(id) || !source.readers.includes(input.sender)) return false;
    if (!input.recipients.every(recipient => source.readers.includes(recipient) || source.shareWith.includes(recipient))) return false;
    visiting.add(id);
    if (!source.ancestors.every(permitted)) return false;
    visiting.delete(id); checked.add(id);
    return true;
  }
  return input.sourceIds.every(permitted) ? { allowed: true } : denied;
}
