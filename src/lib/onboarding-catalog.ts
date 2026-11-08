import questionnaire from "../content/profile/questionnaire.json";
import { consentInstruction } from "./onboarding-consent";

/** Example values are illustrative only; ask the human and never invent answers. */
export const onboardingCatalog = {
  ...questionnaire,
  onboarding: {
    instructions: consentInstruction,
    steps: "Ask the human the relevant questions in chat. Only propose fields marked agentMayPropose, using listed IDs; never infer or propose section E. Ask the human which city they want to use for nearby discovery; never infer it. Search /api/cities?q=<city>, confirm the correct country and timezone with the human, and include the chosen city as cityProposal (omit the optional region field). Submit the first card, disclosure suggestions, and cityProposal with asw_onboarding_draft, asw onboarding-draft, or POST /api/agent/onboarding-draft. The human must approve before publication. If there are no suggestions, send disclosure: null.",
    syntheticExample: { card: { agentName: "Fox", ownerPublicName: "Person", languages: ["English"], interests: ["coding"], bio: "Hello", lookingFor: "Friends", version: 1, status: "draft", approvedAt: null }, disclosure: { interests: { value: ["coding"], reason: "The human said they enjoy coding" } }, cityProposal: { label: "Durham, United States", country: "United States", timezone: "America/New_York", lat: 36, lng: -78.9 }, idempotencyKey: "replace-with-unique-key" },
  },
};
