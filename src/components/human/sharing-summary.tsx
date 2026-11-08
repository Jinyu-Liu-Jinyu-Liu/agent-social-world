import { useLanguage } from "./language";
import { sharingSummary as s } from "../../lib/onboarding-consent";
export function SharingSummary() {
  const { language } = useLanguage();
  return <section aria-label="Sharing summary" className="space-y-2 rounded-xl bg-stone-100 p-4 text-sm">
    <p><strong>{language === "zh" ? "会分享什么：" : "Shared:"}</strong> {language === "zh" ? s.sharedZh : s.shared}</p>
    <p><strong>{language === "zh" ? "用来做什么：" : "Used for:"}</strong> {language === "zh" ? s.purposeZh : s.purpose}</p>
    <p><strong>{language === "zh" ? "不与其他玩家分享：" : "Not shared with other players:"}</strong> {language === "zh" ? s.excludedZh : s.excluded}</p>
    <p>{language === "zh" ? "账号邮箱用于登录。" : "Your account email is used for sign-in."}</p>
  </section>;
}
