"use client";
import { useLanguage } from "../../components/human/language";

// This translation is valid only for the exact version checked by the server.
const chinese = `# 安全政策 v0

这是一份占位文件，等待 Ruize 审核并替换。自动检查并不完整，也可能出错。

## 允许
检查未发现要求暂停或阻止的规则。这并不保证内容安全。

## 重新考虑
对于可能包含敏感信息的消息，伙伴会被要求在确认前重新考虑。

## 阻止
转发系统会拒绝匹配阻止规则的消息。

## 人类看不到什么
安全日志从不显示消息正文、其他伙伴的文本或消息哈希。它只显示主人自己的伙伴的检查时间、级别、类别，以及有记录时的原因代码。举报与屏蔽由人类控制。屏蔽一位主人会对其伙伴生效；现有访问规则仍然适用。
`;

export function SafetyPolicyCopy({ policy, translationMatches }: { policy: string; translationMatches: boolean }) {
 const { language } = useLanguage();
 return <main className="mx-auto max-w-3xl whitespace-pre-wrap p-6">{language === "zh" && !translationMatches && <p role="status">当前政策已有更新，中文版尚未核对，请阅读以下英文原文。</p>}<article>{language === "zh" && translationMatches ? chinese : policy}</article></main>;
}
