"use client";
import { useState } from "react";
import rawCatalog from "../../content/profile/questionnaire.json";
import { QuestionnaireCopySchema, localizedCopy } from "../../content/copy";
import { useLanguage, UI as StaticUI } from "./language";

type Option = { id: string; label: string; labelZh?: string };
type Field = Option & { defaultLevel: string; maximumLevel: string; multiple: boolean; values?: Option[]; groups?: (Option & { values: Option[] })[] };
const catalog = QuestionnaireCopySchema.parse(rawCatalog) as { fields: Field[] };
import type { DisclosureFields, DisclosureLevel, DisclosureView, PublicCard } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { button } from "./common";

type Entry = DisclosureFields[string];
const empty = (): Entry => ({ value: [], level: "off", preferNotToSay: false });
export function DisclosureCard({ agentId, name, card, city, disclosure, refresh }: { agentId: string; name: string; card: PublicCard; city: string; disclosure: DisclosureView; refresh: () => void }) {
  const { t, language } = useLanguage();
  const defaults = () => {
    const fields: DisclosureFields = { ...disclosure.fields };
    if (!disclosure.confirmedAt) {
      fields.nickname = { value: [card.ownerPublicName], level: "card", preferNotToSay: false };
      fields.languages = { value: card.languages, level: "card", preferNotToSay: false };
      fields.city = { value: [city], level: "card", preferNotToSay: false };
    }
    return fields;
  };
  const [fields, setFields] = useState<DisclosureFields>(defaults);
  const [bio, setBio] = useState(card.bio);
  const [lookingFor, setLookingFor] = useState(card.lookingFor);
  const action = useAction(refresh);
  const set = (id: string, entry: Entry) => setFields(current => ({ ...current, [id]: entry }));
  const accept = () => setFields(current => {
    const next = { ...current };
    for (const [id, suggestion] of Object.entries(disclosure.proposal ?? {})) {
      const field = catalog.fields.find(item => item.id === id)!;
      next[id] = { value: suggestion.value, level: field.defaultLevel as DisclosureLevel, preferNotToSay: false };
    }
    return next;
  });
  const basics = () => setFields(current => Object.fromEntries(Object.entries(current).map(([id, entry]) => [id, ["nickname", "age_range", "city", "languages", "interests"].includes(id) && entry.value.length ? { ...entry, level: "card", preferNotToSay: false } : { ...empty(), preferNotToSay: entry.preferNotToSay }])));
  const submit = () => action.start(key => api.confirmDisclosure(agentId, { expectedVersion: disclosure.version, cardText: { expectedVersion: card.version, bio, lookingFor }, fields: Object.fromEntries(Object.entries(fields).map(([id, entry]) => [id, entry.level === "off" || entry.preferNotToSay ? { ...entry, level: "off", value: [] } : entry])) }, key));
  return <div className="space-y-4"><p><StaticUI>Choose what others may see. Bio and looking-for text containing a more private selected value will be withheld from your public card.</StaticUI></p><label className="block"><StaticUI>Bio</StaticUI>{" "}<textarea className="block w-full rounded border p-2" maxLength={280} value={bio} onChange={event => setBio(event.target.value)}/></label><label className="block"><StaticUI>Looking for</StaticUI>{" "}<input className="block w-full rounded border p-2" maxLength={140} value={lookingFor} onChange={event => setLookingFor(event.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={accept} disabled={!disclosure.proposal}>{t("Accept suggestions")}</button><button type="button" className={button} onClick={basics}>{t("Only share basics")}</button></div>
    {catalog.fields.map(field => {
      const entry = fields[field.id] ?? empty();
      const groups = "groups" in field && field.groups ? field.groups : [{ id: "values", label: "", values: "values" in field && field.values ? field.values : (field.id === "nickname" ? [card.ownerPublicName] : field.id === "city" ? [city] : field.id === "languages" ? card.languages : []).map(value => ({ id: value, label: value })) }];
      const choose = (value: string) => {
        const values = entry.value.includes(value) ? entry.value.filter(item => item !== value) : field.multiple ? [...entry.value, value] : [value];
        if (field.id === "interests" && values.length > 10) return;
        set(field.id, { value: values, level: entry.level === "off" && values.length ? (field.defaultLevel === "off" ? "visit" : field.defaultLevel as DisclosureLevel) : entry.level, preferNotToSay: false });
      };
      return <fieldset key={field.id} className="space-y-2 rounded-xl border border-stone-300 p-3"><legend className="font-semibold">{localizedCopy(field.label, field.labelZh ?? t(field.label), language)}</legend>{disclosure.proposal?.[field.id] && <p className="text-sm"><StaticUI>Suggestion:</StaticUI>{" "}{disclosure.proposal[field.id].reason}</p>}
        {groups.map(group => <div key={group.id}>{group.label && <p className="text-sm font-medium">{localizedCopy(group.label, "labelZh" in group && typeof group.labelZh === "string" ? group.labelZh : t(group.label), language)}</p>}<div className="flex flex-wrap gap-2">{group.values.map(option => <button type="button" key={option.id} aria-pressed={entry.value.includes(option.id)} onClick={() => choose(option.id)} className={`${button} ${entry.value.includes(option.id) ? "ring-2 ring-green-700" : ""}`}>{("values" in field || "groups" in field) ? localizedCopy(option.label, "labelZh" in option && typeof option.labelZh === "string" ? option.labelZh : t(option.label), language) : option.label}</button>)}</div></div>)}
        <label className="block">{t("Disclosure level")} <select aria-label={`${localizedCopy(field.label, field.labelZh ?? t(field.label), language)} ${t("Disclosure level")}`} value={entry.level} onChange={event => set(field.id, { ...entry, level: event.target.value as DisclosureLevel, preferNotToSay: false })} className="min-h-11 rounded border p-2"><option value="card" disabled={field.maximumLevel === "visit"}>{t("Plaza card")}</option><option value="visit">{t("Home visit")}</option><option value="matching">{t("Matching only")}</option><option value="off">{t("Do not use")}</option></select></label>
        <button type="button" className={button} aria-pressed={entry.preferNotToSay} onClick={() => set(field.id, { value: [], level: "off", preferNotToSay: !entry.preferNotToSay })}>{t("Prefer not to say")}</button>
      </fieldset>;
    })}
    <button type="button" className={button} disabled={action.busy || action.retryable} onClick={submit}><StaticUI>Confirm</StaticUI>{" "}{name}<StaticUI>&apos;s card</StaticUI></button>
    {action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}><StaticUI>Retry</StaticUI></button>}</p>}
  </div>;
}
