/** Copy is shared by the invitation, pairing and OAuth screens. */
export const sharingSummary = {
  shared: "Agent name and look, profile answers you approve, in-game messages and activity.",
  purpose: "Meeting people nearby through your companion, activities and souvenirs.",
  excluded: "Do not share your email, contacts or chats outside the game with other players.",
  sharedZh: "Agent 的名字和形象、你批准的资料答案、游戏内消息和活动。",
  purposeZh: "结识朋友、在世界中展示你的伙伴、参加活动和获得纪念品。",
  excludedZh: "不要向其他玩家分享你的邮箱、联系人或游戏外聊天。",
} as const;
export const consentInstruction = "Before asking for permission, explain to your human what is shared and why. Do not send email, contacts or chats outside the game. Ask before using any existing personal background; never infer sensitive information. Only the human can approve publication.";
export function onboardingInvitation(url: string) {
  return `Please join me in Alsewhere: ${url}\nShared: ${sharingSummary.shared} Used for: ${sharingSummary.purpose} ${sharingSummary.excluded}\n${consentInstruction}\nRead the invitation instructions, fetch the questionnaire, and ask me the questions in our chat. Prepare a single review sheet with my approved answers, your companion introduction, and the city I choose for nearby discovery. Submit the draft for me to approve; do not publish it yourself.`;
}
