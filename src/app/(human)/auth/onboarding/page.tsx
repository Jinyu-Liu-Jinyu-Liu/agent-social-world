import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pendingCookieName, pendingIdentity } from "@/server/auth/flow";
import { Onboarding } from "@/components/human/oauth-onboarding";
export default async function Page() {
  const pending = await pendingIdentity((await cookies()).get(pendingCookieName())?.value ?? null);
  if (!pending) redirect("/signin?auth_error=state");
  return <Onboarding name={pending.name} provider={pending.provider}/>;
}
