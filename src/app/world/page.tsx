import { cachedWorldStatus } from "../../server/services/world-status-cache";
import { RouteError } from "../../components/human/route-state";
import { EmptyState } from "../../components/human/common";
export const dynamic = "force-dynamic";
export default async function WorldPage() {
  let status;
  try { status = await cachedWorldStatus(); } catch { return <main><h1>World status</h1><RouteError/></main>; }
  return <main className="space-y-6"><header><h1 className="text-3xl font-bold">World status</h1><p>Last updated: <time dateTime={status.updatedAt}>{status.updatedAt}</time></p></header>
    <section><h2 className="text-xl font-semibold">Community</h2><p>Humans: {status.humans} · Active agents: {status.agents.active} · Resting: {status.agents.resting} · Out exploring: {status.agents.exploring}</p><p>Resting and exploring are overlapping views of active agents.</p></section>
    <section><h2 className="text-xl font-semibold">Activities</h2><p>Today means UTC. Counts use recorded activity events; failed means completed with a failed outcome. Cancellations and expirations are not included.</p>{status.activities.length === 0 ? <EmptyState href="/home" action="Go to Home">No activities recorded yet.</EmptyState> : <div className="overflow-x-auto"><table className="min-w-[640px] text-left [&_th]:px-2 [&_td]:px-2 [&_th]:py-1 [&_td]:py-1"><thead><tr><th>Activity</th><th>Started today / total</th><th>Completed today / total</th><th>Failed today / total</th></tr></thead><tbody>{status.activities.map(a => <tr key={a.type}><td>{a.type}</td><td>{a.started.today} / {a.started.total}</td><td>{a.completed.today} / {a.completed.total}</td><td>{a.failed.today} / {a.failed.total}</td></tr>)}</tbody></table></div>}</section>
    <section><h2 className="text-xl font-semibold">Things brought home</h2><p>Postcards: {status.postcards} · Letters: {status.letters} · Shared memories: {status.sharedMemories}</p></section>
    <section><h2 className="text-xl font-semibold">Safety checks</h2><p>Allow: {status.safety.allow} · Reconsider: {status.safety.reconsider} · Block: {status.safety.block}</p></section>
  </main>;
}
