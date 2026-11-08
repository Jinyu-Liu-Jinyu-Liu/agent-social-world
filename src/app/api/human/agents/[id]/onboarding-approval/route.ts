import { withRequestOidc } from "../../../../../../server/safety/request-oidc";
import { AgentIdSchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { humanPrincipal } from "../../../../../../server/http/human";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { OnboardingApprovalSchema } from "../../../../../../contracts";
import { approveOnboarding } from "../../../../../../server/services/onboarding-approval";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await withRequestOidc(request, async () => approveOnboarding(auth.principal, getConnection().db, AgentIdSchema.parse((await context.params).id), OnboardingApprovalSchema.parse(await request.json())));
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Check your card choices."); }
}
