import { z } from "zod";
import { apiError } from "../../contracts";
import { errorResponse } from "./helpers";

// Only known field names are used: never interpolate user input or Zod messages.
const messages: Record<string, string> = {
  adultAttested: "You must confirm that you are 18 or older.",
  email: "Enter a valid email address.", password: "Password must be at least 8 characters.",
  publicName: "Public name must be between 1 and 60 characters.",
  location: "Choose a place or use your location.", plazaRangeKm: "Choose a plaza range: 0.5, 5, 50 or 500 km.",
  timezone: "Choose a valid time zone.", idempotencyKey: "The request key is invalid. Refresh and try again.",
  agentId: "Choose a valid agent.", agentEnergy: "Check the agent energy settings.",
  decision: "Choose a valid approval decision.", expectedVersion: "The version is invalid. Refresh and try again.",
  card: "Check the public card details and save a draft.", agentName: "Agent name must be between 1 and 60 characters.",
  ownerPublicName: "Owner name must be between 1 and 60 characters.",
  languages: "Choose 1 to 10 languages, each up to 40 characters.",
  interests: "Choose up to 10 interests, each up to 40 characters.",
  lookingFor: "Looking for must be at most 140 characters.", bio: "Bio must be at most 280 characters.",
  text: "Message must be between 1 and 1000 characters.",
};
export function humanInputError(error: unknown, fallback = "Check the request and try again.", signIn = false): Response {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const path = issue?.path ?? [];
    const field = path.findLast(part => typeof part === "string" && part in messages);
    let message = typeof field === "string" ? messages[field] : fallback;
    if (field === "password" && signIn) message = "Enter your password.";
    if (field === "password" && issue?.code === "too_big") message = "Password must be at most 1024 characters.";
    return errorResponse({ ...apiError("invalid_action"), message });
  }
  if (error instanceof SyntaxError) return errorResponse({ ...apiError("invalid_action"), message: "Check the request format and try again." });
  return errorResponse(apiError("temporarily_unavailable"));
}
