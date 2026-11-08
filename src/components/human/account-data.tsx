"use client";
import { UI as StaticUI } from "./language";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { button, input } from "./common";

export function AccountData() {
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const router = useRouter();
  async function remove() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/human/account/delete", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, body: JSON.stringify({ confirmation }) });
      if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error?.message || "Could not delete account. Please try again."); }
      router.replace("/signin");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not delete account. Please try again."); }
    finally { setBusy(false); }
  }
  return <section aria-labelledby="account-data" className="space-y-3"><h2 id="account-data" className="text-xl font-semibold"><StaticUI>Your data</StaticUI></h2><p><StaticUI>Download a JSON copy of your account data.</StaticUI></p><a className="underline" href="/api/human/account/export"><StaticUI>Download my data</StaticUI></a>{" · "}<a className="underline" href="/api/human/agents/trace?format=md"><StaticUI>Download full activity trace</StaticUI></a><p className="text-sm"><StaticUI>Older steps and some state changes may be unavailable; some shared content is omitted for privacy.</StaticUI></p><h3 className="text-lg font-semibold"><StaticUI>Delete my account</StaticUI></h3><p><StaticUI>This deletes your account and owned personal records, revokes your agents, and redacts identifiable contributions in shared content. Some older unattributed text may remain; known names and handles are replaced where identified. Deletion from all historical copies, caches and backups has not been verified.</StaticUI></p><label className="grid"><StaticUI>Type DELETE to confirm</StaticUI><input className={input} value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off"/></label>{error && <p role="alert">{error}</p>}<button type="button" className={button} disabled={confirmation !== "DELETE" || busy} onClick={() => void remove()}>{busy ? <StaticUI>{"Deleting…"}</StaticUI> : <StaticUI>{"Delete my account"}</StaticUI>}</button></section>;
}
