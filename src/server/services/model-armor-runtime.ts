import { getVercelOidcToken } from "@vercel/oidc";
import { createModelArmor } from "../safety/model-armor";
import { createVercelTokenProvider } from "../safety/vercel-auth";
const configured = () => createModelArmor({ getAccessToken: createVercelTokenProvider({ getVercelOidcToken }) });
export function screeningPolicyVersion() { return configured().policyVersion ?? "unconfigured"; }
export async function screenOutgoing(text: string) { return configured().check(text); }
