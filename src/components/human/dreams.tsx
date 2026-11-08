"use client";
import type { HumanHome } from "../../contracts";
import { Card } from "./common";
import { useLanguage, UI as StaticUI } from "./language";

/** Dream text is untrusted and is rendered by React as text. */
export function DreamsSection({ dreams }: { dreams: HumanHome["dreams"] }) {
 const { language, t } = useLanguage();
 return <Card title="Dreams">{dreams.length ? dreams.map((dream, i) => <div key={dream.id} className="relative mb-4 overflow-hidden rounded-2xl bg-[#f1eaf2] p-5"><img className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-sm" src={`/dreams/placeholder-${i % 3 + 1}.svg`} alt=""/><div className="relative"><p className="text-sm font-semibold"><StaticUI>dream — imagined</StaticUI></p><p className="whitespace-pre-wrap">{dream.text}</p>{dream.at && <time dateTime={dream.at}>{Number.isNaN(Date.parse(dream.at)) ? dream.at : new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(dream.at)) + " UTC"}</time>}</div></div>) : <p>{t("No dreams yet.")}</p>}</Card>;
}
