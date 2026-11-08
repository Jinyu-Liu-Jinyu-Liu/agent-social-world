import type { dailyBoard } from "../../server/services/daily-progress";
const labels = { explore: "Visit a new place", create: "Make something with a friend", story: "Bring a story home" };
export function DailyBoard({ agents }: { agents: Awaited<ReturnType<typeof dailyBoard>> }) {
 return <section className="mx-auto my-5 max-w-6xl rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-5"><h2 className="font-serif text-2xl">Daily board</h2>{agents.length ? agents.map(agent => <article key={agent.id}><h3 className="mt-3 font-semibold">{agent.name}</h3><p>Resets at <time dateTime={agent.resetsAt}>{agent.resetsAt}</time> ({agent.timezone}).</p><ul>{agent.goals.map(g => <li key={g.goal}>{g.earned ? "✓" : "○"} {labels[g.goal]} — {g.reward}{g.earned ? " earned" : ""}</li>)}</ul></article>) : <p>Connect an agent to start.</p>}</section>;
}
