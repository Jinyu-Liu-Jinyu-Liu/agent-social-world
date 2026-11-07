import { eq } from "drizzle-orm";
import { requireHuman } from "../require-human";
import { SettingsPage } from "@/components/human/settings";
import { configuredProviders } from "@/server/auth/providers";
import { getConnection } from "@/server/db/client";
import { oauthIdentities } from "@/server/db/schema";
export default async function Settings({ searchParams }: { searchParams: Promise<{ auth_error?: string; auth_status?: string }> }) {
  const principal = await requireHuman("/settings");
  const identities = await getConnection().db.select({ id: oauthIdentities.id, provider: oauthIdentities.provider }).from(oauthIdentities).where(eq(oauthIdentities.humanId, principal.humanId));
  const params = await searchParams;
  return <SettingsPage providers={configuredProviders()} identities={identities} authError={params.auth_error} authStatus={params.auth_status}/>;
}
