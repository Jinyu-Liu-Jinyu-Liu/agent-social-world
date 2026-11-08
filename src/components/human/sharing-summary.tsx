import { sharingSummary as s } from "../../lib/onboarding-consent";
export function SharingSummary() {
  return <section aria-label="Sharing summary" className="space-y-2 rounded-xl bg-stone-100 p-4 text-sm">
    <p><strong>会分享什么 / Shared:</strong> {s.sharedZh} {s.shared}</p>
    <p><strong>用来做什么 / Used for:</strong> {s.purposeZh} {s.purpose}</p>
    <p><strong>不与其他玩家分享 / Not shared with other players:</strong> {s.excludedZh} {s.excluded}</p>
    <p>账号邮箱用于登录。 Your account email is used for sign-in.</p>
  </section>;
}
