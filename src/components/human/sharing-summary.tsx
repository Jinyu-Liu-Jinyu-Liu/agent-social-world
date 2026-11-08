"use client";
import { sharingSummary as s } from "../../lib/onboarding-consent";
import { useLanguage } from "./language";
export function SharingSummary() {
  const { language } = useLanguage();
  const zh = language === "zh";
  return <section aria-label="Sharing summary" className="space-y-2 rounded-xl bg-stone-100 p-4 text-sm">
    <p><strong>{zh ? "会分享什么：" : "Shared:"}</strong> {zh ? s.sharedZh : s.shared}</p>
    <p><strong>{zh ? "用来做什么：" : "Used for:"}</strong> {zh ? s.purposeZh : s.purpose}</p>
    <p><strong>{zh ? "不与其他玩家分享：" : "Keep private:"}</strong> {zh ? s.excludedZh : s.excluded}</p>
    <p>{zh ? "账号邮箱仅用于登录。你可以跳过任何问题，资料在你批准后才会发布。" : "Your account email is used for sign-in. You can skip any question; profile details are published only after you approve."}</p>
  </section>;
}
