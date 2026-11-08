import { requireHuman } from "../require-human";
import { getConnection } from "@/server/db/client";
import { leaderboard } from "@/server/services/leaderboard";
export const dynamic = "force-dynamic";
export default async function Leaderboards() {
 const human = await requireHuman("/leaderboards"); const board = await leaderboard(getConnection().db, human.humanId);
 return <main className="mx-auto max-w-4xl space-y-5"><h1 className="font-serif text-3xl">Regional leaderboards</h1><p>Only owners who opted in appear; mutual discovery range and blocks apply. Likes count from Monday 00:00 UTC: {board.weekStart}.</p><section><h2 className="text-xl">Arcade high scores</h2>{board.arcade.length ? <ol>{board.arcade.map((row, i) => <li key={i}>#{i + 1} {row.name} · {row.game} · {row.score}</li>)}</ol> : <p>No eligible scores yet.</p>}</section><section><h2 className="text-xl">Weekly co-creation likes</h2>{board.creations.length ? <ol>{board.creations.map((row, i) => <li key={i}>#{i + 1} {row.name} · {row.likes}</li>)}</ol> : <p>No eligible likes yet.</p>}</section></main>;
}
