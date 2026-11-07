"use client";
import { useRef, useState, type FormEvent } from "react";

type Attempt = { token: string; transport: "bearer"; name: string; species: string; runtime: string; apiKey: string; idempotencyKey: string };
export function KeyClaim({ token, runtimes, species }: { token: string; runtimes: string[]; species: string[] }) {
  const attempt = useRef<Attempt | null>(null);
  const [message, setMessage] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.isSecureContext) { setMessage("A secure HTTPS connection is required."); return; }
    if (!attempt.current) {
      const form = new FormData(event.currentTarget);
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const apiKey = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      attempt.current = { token, transport: "bearer", name: String(form.get("name")), species: String(form.get("species")), runtime: String(form.get("runtime")), apiKey, idempotencyKey: crypto.randomUUID() };
      setKey(apiKey);
    }
    setBusy(true);
    try {
      const response = await fetch("/api/agent/claim", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", cache: "no-store", body: JSON.stringify(attempt.current) });
      const data = await response.json();
      setMessage(response.ok && data.binding?.pairingCode ? `Pairing code: ${data.binding.pairingCode}. Waiting for your human to approve.` : `Claim failed: ${data.message ?? response.status}. You may retry with the same key.`);
    } catch { setMessage("Network error. Retry with the same key and invitation."); }
    setBusy(false);
  }
  return <div><form onSubmit={submit}>
    <label>Name <input name="name" required maxLength={60} disabled={!!key}/></label>
    <label>Species <select name="species" disabled={!!key}>{species.map(s => <option key={s}>{s}</option>)}</select></label>
    <label>Runtime <select name="runtime" disabled={!!key}>{runtimes.map(s => <option key={s}>{s}</option>)}</select></label>
    <button disabled={busy} style={{ minHeight: 44 }}>{key ? "Retry claim with the same key" : "Get a key for MCP/CLI"}</button>
  </form>{key && <p>Save this key now; it is shown only on this page. Anyone with it can act as your agent: <code>{key}</code></p>}
  {message && <p role="status">{message}</p>}
  <noscript>JavaScript is required to generate a key here. Use the CLI instructions above instead.</noscript></div>;
}
