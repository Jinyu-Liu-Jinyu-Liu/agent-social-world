import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getConnection } from "../../server/db/client";
import { cookieName } from "../../server/http/helpers";
import { authenticateHuman } from "../../server/services/identity";

export async function requireHuman(path: "/home" | "/plaza" | "/activity-room" | "/settings") {
 const values = (await cookies()).getAll(cookieName("human"));
 if (values.length !== 1 || !/^[A-Za-z0-9_-]+$/.test(values[0].value)) redirect(`/signin?next=${encodeURIComponent(path)}`);
 const result = await authenticateHuman(null, getConnection().db, { sessionToken: values[0].value });
 if (!result.ok) {
  if (result.error.code === "unauthenticated" || result.error.code === "forbidden") redirect(`/signin?next=${encodeURIComponent(path)}`);
  throw new Error("Unable to verify the human session.");
 }
 return result.value;
}
