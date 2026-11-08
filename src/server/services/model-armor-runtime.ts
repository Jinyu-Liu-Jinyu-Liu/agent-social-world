import { getVercelOidcToken } from "@vercel/oidc";
import { createModelArmor } from "../safety/model-armor";
import { createVercelTokenProvider } from "../safety/vercel-auth";
import { requestOidc } from "../safety/request-oidc";
let identity = "";
let provider: ReturnType<typeof createVercelTokenProvider> | undefined;
const configured = () => {
  const key = JSON.stringify([process.env.MODEL_ARMOR_WIF_PROJECT_NUMBER, process.env.MODEL_ARMOR_WIF_POOL, process.env.MODEL_ARMOR_WIF_PROVIDER, process.env.MODEL_ARMOR_SERVICE_ACCOUNT]);
  if (!provider || key !== identity) { identity = key; provider = createVercelTokenProvider({ getVercelOidcToken: () => requestOidc.getStore() ?? getVercelOidcToken() }); }
  return createModelArmor({ getAccessToken: provider });
};
export function screeningPolicyVersion() { return configured().policyVersion ?? "unconfigured"; }
export async function screenOutgoing(text: string) { return configured().check(text); }
