import { withRequestOidc } from "../../../../server/safety/request-oidc";
import { ZodError } from "zod";
import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { OnboardingDraftSchema } from "../../../../contracts";
import { submitOnboardingDraft } from "../../../../server/services/onboarding-draft";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const auth = await agentPrincipal(request, "onboarding");
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await withRequestOidc(request, async () => submitOnboardingDraft(auth.principal, getConnection().db, OnboardingDraftSchema.parse(await request.json())));
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
