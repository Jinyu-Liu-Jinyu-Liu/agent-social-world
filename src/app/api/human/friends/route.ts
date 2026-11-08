import { eq, inArray, or } from "drizzle-orm";
import { apiError } from "@/contracts";
import { getConnection } from "@/server/db/client";
import { humanFriendships, humans } from "@/server/db/schema";
import { humanPrincipal } from "@/server/http/human";
import { errorResponse } from "@/server/http/helpers";
import { detectOutgoing } from "@/server/safety/detector";
export async function GET(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const db = getConnection().db, id = auth.principal.humanId;
  const links = await db.select().from(humanFriendships).where(or(eq(humanFriendships.firstHuman, id), eq(humanFriendships.secondHuman, id)));
  const ids = links.map(link => link.firstHuman === id ? link.secondHuman : link.firstHuman);
  const friends = ids.length ? await db.select({ id: humans.id, name: humans.publicName }).from(humans).where(inArray(humans.id, ids)) : [];
  return Response.json({ friends: friends.map(friend => ({ ...friend, name: detectOutgoing(friend.name).tier === "allow" ? friend.name : "Friend" })) }, { headers: { "Cache-Control": "no-store" } });
 } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
