import questionnaire from "../content/profile/questionnaire.json";
import { consentInstruction } from "./onboarding-consent";

/** Example values are illustrative only; ask the human and never invent answers. */
export const onboardingCatalog = {
  ...questionnaire,
  onboarding: {
    instructions: consentInstruction,
    steps: "Ask the human the relevant questions in chat. Only propose fields marked agentMayPropose, using listed IDs; never infer or propose section E. Submit the first card and disclosure suggestions with asw_onboarding_draft, asw onboarding-draft, or POST /api/agent/onboarding-draft. The human must approve before publication. If there are no suggestions, send disclosure: null.",
    syntheticExample: { card: { agentName: "Fox", ownerPublicName: "Person", languages: ["English"], interests: ["coding"], bio: "Hello", lookingFor: "Friends", version: 1, status: "draft", approvedAt: null }, disclosure: { interests: { value: ["coding"], reason: "The human said they enjoy coding" } }, idempotencyKey: "replace-with-unique-key" },
  },
};
