import { requireHuman } from "../require-human";
import { HomePage } from "@/components/human/home";
import { getConnection } from "@/server/db/client";
import { conversations } from "@/server/services/chat-human";
export default async function Home() {
  const human = await requireHuman("/home");
  const items = await conversations(human, getConnection().db);
  return <><HomePage/><section aria-labelledby="conversations-title" className="mx-auto max-w-6xl rounded-3xl border border-[#bbae8f] bg-[#fffbed] p-4 text-[#604331]"><h2 id="conversations-title" className="font-serif text-xl font-bold">Conversations</h2>{items.length ? <ul>{items.map((item, index) => <li key={index}>{item.agentName} with {item.peers.join(", ")} · {item.count} messages · last activity <time dateTime={item.lastAt}>{item.lastAt}</time></li>)}</ul> : <p>No conversations yet.</p>}</section></>;
}
