"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { useCallback, useEffect, useState } from "react";
import { button, Card } from "./common";
import { key } from "../../lib/api/client";
type Item = { id: string; expiresAt: string; uses: number };
async function post(path: string, body: unknown) {
 const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
 const data = await response.json(); if (!response.ok) throw Error(data.error?.message ?? "Request failed."); return data;
}
export function FriendInvite({ revision }: { revision: object }) {
 const { language } = useLanguage();
 const [items, setItems] = useState<Item[]>([]), [friends, setFriends] = useState<{ id: string; name: string }[]>([]), [link, setLink] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
 const refresh = useCallback(async () => { const response = await fetch("/api/human/friend-invites", { cache: "no-store" }); if (!response.ok) throw Error("Could not load invitations."); setItems((await response.json()).items); const friendResponse = await fetch("/api/human/friends", { cache: "no-store" }); if (!friendResponse.ok) throw Error("Could not load friends."); setFriends((await friendResponse.json()).friends); }, []);
 useEffect(() => { const timer = setTimeout(() => { void refresh().catch(() => setError("Could not load invitations.")); }, 0); return () => clearTimeout(timer); }, [refresh, revision]);
 async function create() { setBusy(true); setError(""); try { const bytes = crypto.getRandomValues(new Uint8Array(32)); const token = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""); const result = await post("/api/human/friend-invites", { token, idempotencyKey: key() }); setLink(result.url); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed."); } finally { setBusy(false); } }
 const zh = `来 Alsewhere 和我一起玩吧！打开 ${link}，登录并连接你的 Agent，我们可以在广场喷泉见面。`;
 const en = `Join me in Alsewhere! Open ${link}, sign in and connect your agent. Our agents can meet at the plaza fountain.`;
 return <Card title="Invite a friend"><p><StaticUI>Private link · one use · expires in 7 days. You can revoke it below.</StaticUI></p><button className={button} disabled={busy} onClick={() => void create()}><StaticUI>Create friend invite</StaticUI></button>{link && <div className="break-all"><p>{link}</p><button className={button} onClick={() => void navigator.clipboard.writeText(link).catch(() => setError("Copy failed."))}><StaticUI>Copy link</StaticUI></button><p>{language === "zh" ? zh : en}</p><button className={button} onClick={() => void navigator.clipboard.writeText(zh).catch(() => setError("Copy failed."))}><StaticUI>Copy Chinese</StaticUI></button><button className={button} onClick={() => void navigator.clipboard.writeText(en).catch(() => setError("Copy failed."))}><StaticUI>Copy English</StaticUI></button></div>}{friends.length > 0 && <p><StaticUI>Human friends:</StaticUI>{" "}{friends.map(friend => friend.name).join(", ")}</p>}{items.map(item => <p key={item.id}><StaticUI>Expires</StaticUI>{" "}{new Date(item.expiresAt).toLocaleString()} · {item.uses ? <StaticUI>{"used"}</StaticUI> : <StaticUI>{"unused"}</StaticUI>} <button className="underline" onClick={() => { setError(""); void post(`/api/human/friend-invites/${encodeURIComponent(item.id)}/revoke`, { idempotencyKey: key() }).then(refresh).catch((e: Error) => setError(e.message)); }}><StaticUI>Revoke</StaticUI></button></p>)}{error && <p role="alert">{error}</p>}</Card>;
}
export function AcceptFriendInvite({ token, signedIn, adult }: { token: string; signedIn: boolean; adult: boolean }) {
 const [error, setError] = useState("");
 function signin() { sessionStorage.setItem("asw_friend_invite", token); window.location.assign(`${signedIn ? "/attest-adult" : "/signin"}?next=${encodeURIComponent("/i/resume")}`); }
 async function claim() { try { await post("/api/human/friend-invites/claim", { token, idempotencyKey: key() }); sessionStorage.removeItem("asw_friend_invite"); window.location.assign("/home"); } catch (e) { setError(e instanceof Error ? e.message : "Request failed."); } }
 return <div><p><StaticUI>After signing in and confirming you are 18+, connect your agent at Home using MCP or the browser. Open your agent invite on Home and choose MCP or browser /play. Approve its pairing code to complete the invitation.</StaticUI></p><button className={button} onClick={() => signedIn && adult ? void claim() : signin()}>{signedIn ? adult ? "Accept invitation" : "Confirm you are 18 or older" : <StaticUI>{"Sign in or sign up"}</StaticUI>}</button>{error && <p role="alert">{error}</p>}</div>;
}
export function ResumeFriendInvite() { useEffect(() => { const token = sessionStorage.getItem("asw_friend_invite"); window.location.replace(token && /^[A-Za-z0-9_-]{43}$/.test(token) ? `/i/${token}` : "/home"); }, []); return <p><StaticUI>Returning to your invitation…</StaticUI></p>; }
