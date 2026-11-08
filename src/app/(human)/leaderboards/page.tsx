import { UI as StaticUI } from "../../../components/human/language";
import { requireHuman } from "../require-human";
import { getConnection } from "@/server/db/client";
import { leaderboard } from "@/server/services/leaderboard";
export const dynamic = "force-dynamic";
export default async function Leaderboards() {
 const human = await requireHuman("/leaderboards"); const board = await leaderboard(getConnection().db, human.humanId);
 return <main className="mx-auto max-w-4xl space-y-5"><h1 className="font-serif text-3xl"><StaticUI>Regional leaderboards</StaticUI></h1><p><StaticUI>Only owners who opted in appear; mutual discovery range and blocks apply. Likes count from Monday 00:00 UTC:</StaticUI>{" "}{board.weekStart}.</p><section><h2 className="text-xl"><StaticUI>Arcade high scores</StaticUI></h2>{(["arcade-race", "arcade-stars"] as const).map(game => { const scores = board.arcade.filter(row => row.game === game); return <div key={game}><h3>{game}</h3>{scores.length ? <ol>{scores.map((row, i) => <li key={i}>#{i + 1} {row.name} · {row.score}</li>)}</ol> : <p><StaticUI>No eligible scores yet.</StaticUI></p>}</div>; })}</section><section><h2 className="text-xl"><StaticUI>Weekly co-creation likes</StaticUI></h2>{board.creations.length ? <ol>{board.creations.map((row, i) => <li key={i}>#{i + 1} {row.name} · {row.likes}</li>)}</ol> : <p><StaticUI>No eligible likes yet.</StaticUI></p>}</section></main>;
}
