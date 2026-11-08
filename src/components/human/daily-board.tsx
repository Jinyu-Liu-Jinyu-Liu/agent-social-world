"use client";
import { DailyBoardSchema } from "../../contracts/daily";
import { usePoll } from "../../lib/api/use-poll";
import type { dailyBoard } from "../../server/services/daily-progress";
import { KitIcon } from "./ui-kit";
const labels = { explore: "Visit a new place", create: "Make something with a friend", story: "Bring a story home" };
const goalIcons = { explore: "goal-explore", create: "goal-create", story: "goal-story" } as const;
const rewardIcons = { badge: "badge-gold", sticker: "badge-sticker" } as const;
async function fetchBoard() {
 const response = await fetch("/api/human/daily", { cache: "no-store" });
 if (!response.ok) throw new Error("Daily board unavailable. Retrying…");
 return DailyBoardSchema.parse(await response.json());
}
export function DailyBoard({ agents }: { agents: Awaited<ReturnType<typeof dailyBoard>> }) {
 const state = usePoll(fetchBoard); const current = state.data ?? agents;
 return <section className="uk-card mx-auto my-5 max-w-6xl p-3"><h2 className="font-serif text-2xl">Daily board</h2>{state.error ? <p role="alert">{state.error}</p> : current.length ? current.map(agent => <article key={agent.id}><h3 className="mt-3 font-semibold">{agent.name}</h3><p>Resets at <time dateTime={agent.resetsAt}>{agent.resetsAt}</time> ({agent.timezone}).</p><ul className="uk-goals">{agent.goals.map(g => <li key={g.goal}><KitIcon name={g.earned ? "mini-check-on" : "mini-check-off"} alt={g.earned ? "✓" : "○"}/><KitIcon name={goalIcons[g.goal]}/> <span>{labels[g.goal]} — {g.reward}{g.earned ? " earned" : ""}</span><KitIcon name={g.earned ? rewardIcons[g.reward] : "badge-locked"}/></li>)}</ul></article>) : <p>Connect an agent to start.</p>}</section>;
}
