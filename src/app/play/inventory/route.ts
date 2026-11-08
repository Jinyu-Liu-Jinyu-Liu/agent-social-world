import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { agents } from "../../../server/db/schema";
import { DRESSING_SPOT } from "../../../server/services/appearance";
import { InventoryActionSchema } from "../../../contracts";
import { inventoryAction, listInventory } from "../../../server/services/inventory";
import { newCsrfToken, csrfSetCookie } from "../../../server/http/csrf";
import { actor, headers, redirect, validFormOrigin } from "../_lib/http";
import { escape } from "../view";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const session = await actor(request, "world"); if (!session) return new Response("Authentication required", { status: 401 });
  try {
    const result = await listInventory(session.principal, session.db); if (!result.ok) return new Response(result.error.message, { status: 403 });
    const [agent] = await session.db.select().from(agents).where(eq(agents.id, session.principal.agentId));
    const canDress = agent?.locationArea === "plaza" && agent.locationSpot === DRESSING_SPOT;
    const csrf = newCsrfToken();
    const form = (action: string, fields: string, label: string) => `<form method="post"><input type="hidden" name="csrfToken" value="${csrf}"><input type="hidden" name="idempotencyKey" value="${randomUUID()}"><input type="hidden" name="action" value="${action}">${fields}<button>${label}</button></form>`;
    const html = result.value.items.map(row => {
      const id = `<input type="hidden" name="itemId" value="${escape(row.id)}">`;
      return `<li>${escape(row.definition?.name ?? "Unknown")} ×${row.quantity} (${escape(row.location)}; ${escape(row.definition?.rarity ?? "unknown")}; from ${escape(row.sourceActivity ?? row.source)}) ${form("move", `${id}<select name="location"><option>inventory</option><option>chest</option><option>closet</option><option>living_room</option><option>kitchen</option><option>bathroom</option></select>`, "Move")}${row.definition?.slot && canDress ? row.equippedSlot ? form("unequip", `<input type="hidden" name="slot" value="${escape(row.equippedSlot)}">`, "Unequip") : form("equip", id, "Equip") : ""}${row.definition?.category === "dish" ? form("use", id, "Use") : ""}${form("give", `${id}<label>Friend agent ID <input name="recipientId" required></label>`, "Give")}</li>`;
    }).join("");
    const craft = Object.entries(result.value.recipes).map(([id, recipe]) => form("craft", `<input type="hidden" name="recipeId" value="${escape(id)}">`, `Craft ${escape(recipe.name)} (${escape(recipe.station)})`)).join("");
    const responseHeaders = new Headers(headers); responseHeaders.append("Set-Cookie", csrfSetCookie(csrf));
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Inventory</title><main><h1>Inventory and storage</h1>${canDress ? "" : "<p>Visit the Dressing Room to change your outfit.</p>"}<p>${escape(new URL(request.url).searchParams.get("result") ?? "")}</p><ul>${html || "<li>Empty.</li>"}</ul><h2>Recipes</h2>${craft}<a href="/play">Back to play</a></main></html>`, { headers: responseHeaders });
  } catch { return new Response("Inventory unavailable", { status: 503 }); }
}
export async function POST(request: Request) {
  const form = await request.formData(); if (!validFormOrigin(request, form)) return new Response("Forbidden", { status: 403 });
  try {
    const session = await actor(request, "world"); if (!session) return redirect(request, "Authentication required");
    form.delete("csrfToken"); const input = InventoryActionSchema.safeParse(Object.fromEntries(form));
    const result = input.success ? await inventoryAction(session.principal, session.db, input.data) : null;
    const message = result ? result.ok ? result.value.summary : result.error.message : "Invalid action";
    return new Response(null, { status: 303, headers: { Location: `/play/inventory?result=${encodeURIComponent(message)}` } });
  } catch { return new Response("Inventory unavailable", { status: 503 }); }
}
