"use client";
import type { HumanHome } from "../../contracts";
import { useLanguage } from "./language";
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
  categories: [...categories].map(([activity, ids]) => ({ activity, count: ids.size })).sort((a, b) => a.activity.localeCompare(b.activity)),
  friend: home.friends.some(friend => friend.friendsSince !== null),
  creation: (home.journal ?? []).some(card => !!card.artifact),
  rare: cards.some(card => card.rarity !== "common"),
 };
}

export function CollectionBook({ home }: { home: HumanHome }) {
 const { language } = useLanguage(); const p = collectionProgress(home); const zh = language === "zh";
 const achievements = [[zh ? "第一位朋友" : "First friend", p.friend], [zh ? "第一次共创" : "First co-creation", p.creation], [zh ? "第一张稀有卡" : "First rare card", p.rare]] as const;
 return <Card title={zh ? "收藏册" : "Collection book"}>
  <p>{zh ? "从你可以查看的收藏中计算；重复卡片按一种计算。" : "Calculated from your visible collection; duplicate cards count once."}</p>
  <h3 className="mt-3 font-semibold">{zh ? "成就" : "Achievements"}</h3><ul>{achievements.map(([label, earned]) => <li key={label}>{earned ? "✓" : "○"} {label} — {earned ? (zh ? "已获得" : "earned") : (zh ? "尚未获得" : "not yet")}</li>)}</ul>
  <h3 className="mt-3 font-semibold">{zh ? "卡片类别" : "Card categories"}</h3>{p.categories.length ? <ul>{p.categories.map(category => <li key={category.activity}>{category.activity}: {category.count} {zh ? "种" : "unique"}</li>)}</ul> : <p>{zh ? "还没有卡片。" : "No cards yet."}</p>}
 </Card>;
}
