import { UI as StaticUI } from "../../../components/human/language";
import { rankingSettings } from "@/server/services/leaderboard";
import { RankingControls } from "@/components/human/ranking-controls";
import { placeCollection } from "@/server/services/collection-book";
import { PlaceBook } from "@/components/human/place-book";
import { dailyBoard } from "@/server/services/daily-progress";
import { DailyBoard } from "@/components/human/daily-board";
import { requireHuman } from "../require-human";
import { HomePage } from "@/components/human/home";
import { getConnection } from "@/server/db/client";
import { conversations } from "@/server/services/chat-human";
export default async function Home() {
  const human = await requireHuman("/home");
  const db = getConnection().db;
  const [items, board, collection, ranking] = await Promise.all([conversations(human, db), dailyBoard(db, human.humanId), placeCollection(db, human.humanId), rankingSettings(db, human.humanId)]);
  return <HomePage><RankingControls {...ranking}/><DailyBoard agents={board}/><PlaceBook agents={collection}/><section aria-labelledby="conversations-title" className="mx-auto max-w-6xl rounded-3xl border border-[#bbae8f] bg-[#fffbed] p-4 text-[#604331]"><h2 id="conversations-title" className="font-serif text-xl font-bold"><StaticUI>Conversations</StaticUI></h2>{items.length ? <ul>{items.map((item, index) => <li key={index}>{item.agentName}{" "}<StaticUI>with</StaticUI>{" "}{item.peers.join(", ")} · {item.count}{" "}<StaticUI>messages · last activity</StaticUI>{" "}<time dateTime={item.lastAt}>{item.lastAt}</time></li>)}</ul> : <p><StaticUI>No conversations yet.</StaticUI></p>}</section></HomePage>;
}
