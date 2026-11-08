import { eq } from "drizzle-orm";
import { humans } from "../../server/db/schema";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getConnection } from "../../server/db/client";
import { cookieName } from "../../server/http/helpers";
import { authenticateHuman } from "../../server/services/identity";

export async function currentHuman() {
 const values = (await cookies()).getAll(cookieName("human"));
 if (values.length !== 1 || !/^[A-Za-z0-9_-]+$/.test(values[0].value)) return null;
 const result = await authenticateHuman(null, getConnection().db, { sessionToken: values[0].value });
 if (!result.ok) {
  if (result.error.code === "unauthenticated" || result.error.code === "forbidden") return null;
  throw new Error("Unable to verify the human session.");
 }
 return result.value;
}

export async function requireHuman(path: "/home" | "/plaza" | "/activity-room" | "/settings" | "/leaderboards") {
 const human = await currentHuman();
 if (!human) redirect(`/signin?next=${encodeURIComponent(path)}`);
 const [row] = await getConnection().db.select({ adultAttestedAt: humans.adultAttestedAt, locationSet: humans.locationSet }).from(humans).where(eq(humans.id, human.humanId)).limit(1);
 if (!row?.adultAttestedAt) redirect(`/attest-adult?next=${encodeURIComponent(path)}`);
 if (row?.locationSet === false && path !== "/home" && path !== "/settings") redirect("/home");
 return human;
}
