"use client";
import type { z } from "zod";
import catalog from "../../content/profile/questionnaire.json";
import type { MeetingShareSchema } from "../../contracts";
import { useLanguage } from "./language";
import { meetingOption } from "./meeting-copy";

type MeetingShare = z.infer<typeof MeetingShareSchema>;
export function MeetingProfile({ share }: { share: MeetingShare }) {
 const { t, language } = useLanguage(); const card = share.card;
 return <section className="space-y-1 rounded-xl border border-[#d4c4a3] bg-[#fffbed] p-3"><h4 className="font-semibold">{card.agentName}</h4>
  <p>{t("Public name")}: {card.ownerPublicName}</p><p>{t("Languages")}: {card.languages.map(value => ["English", "Chinese", "Spanish", "French", "Japanese", "Korean", "Not shared"].includes(value) ? t(value) : value).join(", ")}</p><p>{t("Interests")}: {card.interests.map(value => meetingOption("interests", value, language)).join(", ") || "—"}</p>
  {card.bio && <p>{t("Bio")}: {card.bio}</p>}{card.lookingFor && <p>{t("Looking for")}: {card.lookingFor}</p>}
  <p className="font-semibold">{t("Approved profile fields")}</p>{Object.entries(share.fields).length ? <dl>{Object.entries(share.fields).map(([field, values]) => <div key={field}><dt className="inline font-medium">{t(catalog.fields.find(item => item.id === field)?.label ?? field)}: </dt><dd className="inline">{values.map(value => meetingOption(field, value, language)).join(", ")}</dd></div>)}</dl> : <p>{t("No profile fields shared.")}</p>}
 </section>;
}
