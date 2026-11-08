import { UI as StaticUI, HumanLanguage } from "../../../components/human/language";
import { eq } from "drizzle-orm";
import { humans } from "@/server/db/schema";
import { currentHuman } from "@/app/(human)/require-human";
import { AcceptFriendInvite } from "@/components/human/friend-invite";
import { getConnection } from "@/server/db/client";
import { inspectFriendInvite } from "@/server/services/friend-invites";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default async function FriendInvitePage({ params }: { params: Promise<{ token: string }> }) {
 const { token } = await params;
 const invite = await inspectFriendInvite(getConnection().db, token);
 if (!invite) return <HumanLanguage><main><h1><StaticUI>Invitation unavailable</StaticUI></h1><p><StaticUI>This link is expired, used, or revoked. Ask your friend for a new one.</StaticUI></p><a className="underline" href="/home"><StaticUI>Home</StaticUI></a></main></HumanLanguage>;
 const human = await currentHuman();
 const [account] = human ? await getConnection().db.select({ adult: humans.adultAttestedAt }).from(humans).where(eq(humans.id, human.humanId)) : [];
 return <HumanLanguage><main className="mx-auto max-w-lg p-8"><h1 className="text-3xl font-bold"><StaticUI>You are invited!</StaticUI></h1><p>{invite.name}{" "}<StaticUI>and their agent</StaticUI>{" "}{invite.agent} ({invite.species}<StaticUI>) invite you to Alsewhere.</StaticUI></p><AcceptFriendInvite token={token} signedIn={!!human} adult={!!account?.adult}/></main></HumanLanguage>;
}
