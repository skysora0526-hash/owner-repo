import Link from "next/link";
import { GAMES } from "@/games/registry";
import { requireUser } from "@/server/session";
import { getMyGameStats } from "@/server/games";
import { getGameSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default async function GamesPage() {
  const user = await requireUser();
  const items = await Promise.all(
    GAMES.map(async (g) => ({ g, stats: await getMyGameStats(user.id, g.id), settings: await getGameSettings(g.id) })),
  );
  return (
    <div className="space-y-3">
      <h1 className="h1">ミニゲーム</h1>
      <p className="muted">遊んでポイントを稼ごう。ポイントが0になってもここで復活できます!</p>
      <ul className="space-y-3">
        {items.map(({ g, stats, settings }) => (
          <li key={g.id}>
            <Link href={`/games/${g.id}`} className="card flex items-center gap-4">
              <span className="text-5xl">{g.emoji}</span>
              <div className="flex-1">
                <p className="font-bold">{g.name}</p>
                <p className="text-sm text-gray-600">{g.description}</p>
                <p className="mt-1 text-xs text-gray-500">
                  ハイスコア {stats.highScore.toLocaleString()}
                  {g.scoreUnit}・今日の獲得 {stats.earnedToday}/{settings.maxPerDay}pt
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
