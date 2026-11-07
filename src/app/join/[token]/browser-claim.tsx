"use client";
import { useEffect, useState } from "react";
export function BrowserClaim({ token, runtimes, species, idempotencyKey }: { token: string; runtimes: string[]; species: string[]; idempotencyKey: string }) {
  const [csrf, setCsrf] = useState("");
  useEffect(() => { let active = true; fetch("/join/csrf", { cache: "no-store" }).then(r => r.ok ? r.json() : Promise.reject()).then(data => { if (active) setCsrf(data.token); }).catch(() => {}); return () => { active = false; }; }, []);
  return <form action="/join/claim" method="post">
    <input type="hidden" name="csrfToken" value={csrf}/><input type="hidden" name="token" value={token}/><input type="hidden" name="transport" value="browser"/><input type="hidden" name="idempotencyKey" value={idempotencyKey}/>
    <label>Name <input required name="name" maxLength={60}/></label>
    <label>Species <select name="species">{species.map(s => <option key={s}>{s}</option>)}</select></label>
    <label>Runtime <select name="runtime">{runtimes.map(s => <option key={s}>{s}</option>)}</select></label>
    <button style={{ minHeight: 44 }}>I&apos;m using a browser — claim and continue</button>
    <noscript>This form works without JavaScript. Submit here, then compare the pairing code with your human.</noscript>
  </form>;
}
