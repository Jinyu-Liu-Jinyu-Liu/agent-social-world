"use client";
import { collectionCatalog } from "../../content/solo/catalog";
import type { HumanHome } from "../../contracts";
import { useLanguage, UI as StaticUI } from "./language";
import { Card } from "./common";
import { KitIcon, type KitIconName } from "./ui-kit";

/** Derive only from the already-authorized Home projection, not private peer records. */
export function collectionProgress(home: HumanHome) {
 const cards = home.soloCards ?? [];
 const categories = new Map<string, Set<string>>();
 for (const card of cards) {
  const ids = categories.get(card.activity) ?? new Set<string>();
  ids.add(card.id); categories.set(card.activity, ids);
 }
 return {
  categories: collectionCatalog.map(({ activity, cards: catalog }) => { const owned = categories.get(activity) ?? new Set<string>(); return { activity, count: catalog.filter(card => owned.has(card.id)).length, total: catalog.length, cards: catalog.map(card => ({ ...card, owned: owned.has(card.id) })) }; }),
  friend: home.friends.some(friend => friend.friendsSince !== null),
  creation: (home.journal ?? []).some(card => !!card.artifact),
  rare: cards.some(card => card.rarity !== "common"),
 };
}

export function CollectionBook({ home }: { home: HumanHome }) {
 const { language } = useLanguage(); const p = collectionProgress(home); const zh = language === "zh";
 const achievements: [string, boolean, KitIconName][] = [[zh ? "第一位朋友" : "First friend", p.friend, "medal-friend"], [zh ? "第一次共创" : "First co-creation", p.creation, "medal-create"], [zh ? "第一张稀有卡" : "First rare card", p.rare, "medal-rare"]];
 return <Card title={zh ? "收藏册" : "Collection book"}>
  <p>{zh ? "从你可以查看的收藏中计算；重复卡片按一种计算。" : "Calculated from your visible collection; duplicate cards count once."}</p>
  <h3 className="mt-3 font-semibold">{zh ? "成就" : "Achievements"}</h3><ul className="uk-goals">{achievements.map(([label, earned, medal]) => <li key={label}><KitIcon name={earned ? "mini-check-on" : "mini-check-off"} alt={earned ? "✓" : "○"}/><KitIcon name={earned ? medal : "badge-locked"}/> <span>{label} — {earned ? (zh ? "已获得" : "earned") : (zh ? "尚未获得" : "not yet")}</span></li>)}</ul>
  <h3 className="mt-3 font-semibold">{zh ? "卡片类别" : "Card categories"}</h3>{p.categories.map(category => <details key={category.activity}><summary>{category.activity}: {category.count} / {category.total}</summary><ul className="uk-goals">{category.cards.map(card => <li key={card.id}><KitIcon name={card.owned ? "mini-check-on" : "mini-check-off"} alt={card.owned ? "✓" : "○"}/> {card.name}</li>)}</ul></details>)}
 </Card>;
}
