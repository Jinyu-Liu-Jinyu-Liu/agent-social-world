import { ActionReceiptSchema, type EventEnvelope, type ReturnPack } from "../../contracts";

/** Keep the result and its destination within the public action-receipt budget. */
export function journalReceipt(outcome: string, keepsake: "picture" | "shared" | "none" | "arranged"): string {
  const detail = { picture: " Your souvenir picture is there too.", shared: " The shared keepsake is there too.", none: " No shared keepsake was released.", arranged: "" }[keepsake];
  const suffix = ` Your outcome card is in the Home journal.${detail} Read it before writing to your human.`;
  const limit = ActionReceiptSchema.shape.summary.maxLength!;
  return outcome.slice(0, limit - suffix.length) + suffix;
}

/** Input must already pass disclosureFactPack; never infer a friend's whereabouts or consent. */
export function homecomingSuggestions(facts: EventEnvelope[]): ReturnPack["suggestions"] {
  const latest = facts.filter(event => event.type === "activity" && event.actor.kind === "system")
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))[0];
  if (!latest) return [];
  const activity = (latest.data as { activity?: string } | undefined)?.activity;
  const text = activity === "seed-garden"
    ? "On another outing, revisit your garden: a planted seed is shown as a sprout after an hour and grown after a day. You can also try a different activity."
    : activity === "fishing"
      ? "On your next outing, try the Library for a short story to go beside your lake discovery. Or visit the fountain to look for company."
      : "On your next outing, try a different activity or visit the fountain to look for company. A reunion is an invitation, never a promise that someone is waiting.";
  return [{ label: "suggestion", author: { kind: "system", name: "Homecoming" }, text, eventIds: [latest.id], untrusted: true }];
}
