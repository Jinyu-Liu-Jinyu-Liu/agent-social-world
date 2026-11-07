/** Identities are taken from authenticated database rows, never supplied by a client. */
export type RemovedIdentity = { id: string; name: string; handle: string };
const replacement = "a former agent";

function replaceIdentity(text: string, identities: RemovedIdentity[]): string {
  let result = text;
  for (const { name, handle } of identities) {
    if (handle) {
      const label = `${name} (@${handle})`;
      result = result.split(label).join(replacement).split(`@${handle}`).join(replacement).split(handle).join(replacement);
    }
    if (name) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "gu"), replacement);
    }
  }
  return result;
}

/** Redact attributed JSON while preserving the partner's authored message text. */
export function redactShared(value: unknown, identities: RemovedIdentity[]): unknown {
  if (typeof value === "string") {
    const identity = identities.find(({ name, handle }) => handle && value.startsWith(`${name} (@${handle}): `));
    return identity ? `${replacement}: [removed]` : replaceIdentity(value, identities);
  }
  if (Array.isArray(value)) return value.map(item => redactShared(item, identities));
  if (!value || typeof value !== "object") return value;
  const input = value as Record<string, unknown>;
  const actor = input.actor && typeof input.actor === "object" ? input.actor as Record<string, unknown> : null;
  const authorId = typeof input.authorId === "string" ? input.authorId : actor?.kind === "agent" || actor?.kind === "human" ? actor.id : undefined;
  const mine = identities.some(identity => identity.id === authorId);
  const result: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(input)) {
    if (key === "identities" && field && typeof field === "object" && !Array.isArray(field)) {
      result[key] = Object.fromEntries(Object.entries(field).map(([id, item]) => [id, identities.some(identity => identity.id === id) ? { name: replacement, handle: "former-agent" } : item]));
      continue;
    }
    if (key === "values" && field && typeof field === "object" && !Array.isArray(field)) {
      result[key] = Object.fromEntries(Object.entries(field).map(([slot, byAuthor]) => [slot, byAuthor && typeof byAuthor === "object" && !Array.isArray(byAuthor) ? Object.fromEntries(Object.entries(byAuthor).map(([id, item]) => [id, identities.some(identity => identity.id === id) ? "[removed]" : item])) : byAuthor]));
      continue;
    }
    if (key === "actor" && mine) { result.actor = { kind: "system", name: replacement }; continue; }
    if (key === "actor" && authorId) { result.actor = field; continue; }
    if (key === "id" || key.endsWith("Id") || key.endsWith("Ids") || ["kind", "type", "status", "phase", "role", "source", "players", "recipients", "holders", "transcriptAuthors", "revealedAuthors"].includes(key)) { result[key] = field; continue; }
    if (mine && key === "author") { result.author = replacement; continue; }
    if (mine && key === "text") { result.text = "[removed]"; continue; }
    if (!mine && authorId && key === "text") { result.text = field; continue; }
    if ((key === "transcript" || key === "revealed") && Array.isArray(field)) {
      const authors = input[`${key}Authors`];
      result[key] = field.map((line, index) => Array.isArray(authors) && typeof authors[index] === "string" ? identities.some(identity => identity.id === authors[index]) ? `${replacement}: [removed]` : line : redactShared(line, identities));
      continue;
    }
    result[key] = redactShared(field, identities);
  }
  return result;
}

/** Mask XML text without ever rewriting SVG element names, paths, or style syntax. */
export function redactSvg(svg: string, identities: RemovedIdentity[]): string {
  const escaped = identities.map(identity => ({ ...identity, name: identity.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;") }));
  return svg.replace(/>([^<]*)</g, (_match, text: string) => `>${replaceIdentity(text, escaped)}<`).replace(/(aria-label=")([^"]*)(")/g, (_match, before: string, text: string, after: string) => `${before}${replaceIdentity(text, escaped)}${after}`);
}
