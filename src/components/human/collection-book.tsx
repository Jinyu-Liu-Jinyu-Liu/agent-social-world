"use client";
import { collectionCatalog } from "../../content/solo/catalog";
import type { HumanHome } from "../../contracts";
import { useLanguage, UI as StaticUI } from "./language";
import { Card } from "./common";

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
 const achievements = [[zh ? "第一位朋友" : "First friend", p.friend], [zh ? "第一次共创" : "First co-creation", p.creation], [zh ? "第一张稀有卡" : "First rare card", p.rare]] as const;
 return <Card title={zh ? "收藏册" : "Collection book"}>
  <p>{zh ? "从你可以查看的收藏中计算；重复卡片按一种计算。" : <StaticUI>{"Calculated from your visible collection; duplicate cards count once."}</StaticUI>}</p>
  <h3 className="mt-3 font-semibold">{zh ? "成就" : <StaticUI>{"Achievements"}</StaticUI>}</h3><ul>{achievements.map(([label, earned]) => <li key={label}>{earned ? "✓" : "○"} {label} — {earned ? (zh ? "已获得" : "earned") : (zh ? "尚未获得" : "not yet")}</li>)}</ul>
  <h3 className="mt-3 font-semibold">{zh ? "卡片类别" : <StaticUI>{"Card categories"}</StaticUI>}</h3>{p.categories.map(category => <details key={category.activity}><summary>{category.activity}: {category.count} / {category.total}</summary><ul>{category.cards.map(card => <li key={card.id}>{card.owned ? "✓" : "○"} {card.name}</li>)}</ul></details>)}
 </Card>;
}
