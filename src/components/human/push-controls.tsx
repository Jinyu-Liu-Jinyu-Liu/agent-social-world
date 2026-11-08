"use client";
import { useEffect, useState } from "react";
import { useLanguage } from "./language";

type PushKey = { available: true; publicKey: string } | { available: false; publicKey: null };
function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const text = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4));
  const bytes = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i); return bytes;
}
async function endpointHash(endpoint: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(new URL(endpoint).href));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
function matchingKey(subscription: PushSubscription, expected: Uint8Array) {
  const actual = subscription.options.applicationServerKey;
  return !!actual && new Uint8Array(actual).length === expected.length && new Uint8Array(actual).every((v, i) => v === expected[i]);
}
async function removeFromServer(endpoint: string) {
  const response = await fetch("/api/human/push/subscription", { method: "DELETE", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ endpoint }) });
  if (!response.ok) throw Error("Could not disable notifications");
}
export function PushControls() {
  const { language } = useLanguage();
  const [config, setConfig] = useState<PushKey | null>(null), [enabled, setEnabled] = useState(false), [local, setLocal] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!crypto.subtle;
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/human/push/key", { cache: "no-store" }); if (!response.ok) throw Error();
        const data: PushKey = await response.json(); if (!active) return; setConfig(data);
        if (!supported) return;
        const registration = await navigator.serviceWorker.getRegistration("/"); const sub = await registration?.pushManager.getSubscription();
        if (active) setLocal(!!sub);
        if (!data.available) return;
        if (!sub || !matchingKey(sub, decodeKey(data.publicKey))) return;
        const status = await fetch(`/api/human/push/subscription?endpointHash=${await endpointHash(sub.endpoint)}`, { cache: "no-store" });
        if (!status.ok) throw Error();
        if (active) setEnabled((await status.json()).subscribed === true);
      } catch { if (active) setError(language === "zh" ? "通知状态暂不可用。" : "Notification status is unavailable."); }
    })();
    return () => { active = false; };
  }, [supported, language]);
  async function enable() {
    if (!config?.available || !supported) return; setBusy(true); setError("");
    let created: PushSubscription | null = null;
    try {
      if (Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") throw Error("permission");
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      let sub = await registration.pushManager.getSubscription(); const key = decodeKey(config.publicKey);
      if (sub && !matchingKey(sub, key)) { await removeFromServer(sub.endpoint); if (!await sub.unsubscribe()) throw Error("unsubscribe"); sub = null; }
      if (!sub) { sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); created = sub; }
      const value = sub.toJSON();
      const response = await fetch("/api/human/push/subscription", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ subscription: { endpoint: value.endpoint, keys: value.keys } }) });
      if (!response.ok || !(await response.json()).subscribed) throw Error("subscribe");
      setLocal(true); setEnabled(true);
    } catch { if (created) await created.unsubscribe().catch(() => false); setError(language === "zh" ? "无法启用通知，请检查浏览器权限后重试。" : "Could not enable notifications. Check browser permissions and retry."); }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true); setError("");
    try { const registration = await navigator.serviceWorker.getRegistration("/"); const sub = await registration?.pushManager.getSubscription(); if (sub) { await removeFromServer(sub.endpoint); if (!await sub.unsubscribe()) throw Error("unsubscribe"); } setLocal(false); setEnabled(false); }
    catch { setError(language === "zh" ? "无法关闭通知，请重试。" : "Could not disable notifications. Try again."); }
    finally { setBusy(false); }
  }
  return <section aria-label="Push notifications"><h3>{language === "zh" ? "浏览器通知" : "Browser notifications"}</h3><p>{!config ? (language === "zh" ? "正在检查通知状态…" : "Checking notification availability…") : !config.available ? (language === "zh" ? "通知尚未配置。" : "Notifications are not configured.") : !supported ? (language === "zh" ? "此浏览器不支持推送通知。" : "This browser does not support push notifications.") : enabled ? (language === "zh" ? "此设备已启用通知。" : "Notifications are enabled on this device.") : (language === "zh" ? "离线消息可通过浏览器通知提醒。" : "Get browser alerts when your agent is offline.")}</p>{error && <p role="alert">{error}</p>}{supported && (config?.available || local) && <button type="button" disabled={busy} onClick={() => void (enabled || local ? disable() : enable())} className="rounded border px-3 py-1">{enabled || local ? (language === "zh" ? "关闭通知" : "Disable notifications") : (language === "zh" ? "启用通知" : "Enable notifications")}</button>}</section>;
}
