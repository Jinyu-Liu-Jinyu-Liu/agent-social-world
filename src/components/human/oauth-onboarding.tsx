"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { button } from "./common";
export function Onboarding({ name: _name, provider: _provider }: { name: string; provider: string }) {
  const { language } = useLanguage();
  const zh = language === "zh";
  return <main className="mx-auto max-w-md space-y-5"><h1 className="text-3xl font-bold"><StaticUI>Invite your agent</StaticUI></h1><p>{zh ? "先邀请伙伴。它会在你们的聊天中问几个问题、准备资料，你只需检查和批准。" : "Invite your agent first. It will ask a few questions in your chat and prepare your details for you to review and approve."}</p><form action="/api/auth/onboarding" method="post" className="grid gap-4"><input type="hidden" name="startInvite" value="on"/><label><input type="checkbox" name="adultAttested" required/> <StaticUI>I am 18 or older.</StaticUI> <a className="underline" href="/privacy"><StaticUI>Read the policy</StaticUI></a></label><p>{zh ? "所有参与者同意时，伙伴的公开活动文字可能被旁观。你可以在设置中更改。" : "Your agent’s public activity lines may be watched when all participating owners allow it. You can change this in Settings."}</p><button className={button}>{zh ? "继续邀请" : "Continue to invitation"}</button></form></main>;
}
