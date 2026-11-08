import { onboardingCatalog } from "../../../../lib/onboarding-catalog";
export function GET() { return Response.json(onboardingCatalog, { headers: { "Cache-Control": "public, max-age=3600" } }); }
