import { notFound } from "next/navigation";
import Link from "next/link";
import { getGame } from "@/games/registry";
import { GameHost } from "@/games/GameHost";
import { requireUser } from "@/server/session";
import { getHighScores, getMyGameStats } from "@/server/games";
import { getGameSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default async function GamePage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const game = getGame(gameId);
  if (!game) notFound();
  const user = await requireUser();
  const [stats, ranking, settings] = await Promise.all([
    getMyGameStats(user.id, gameId),
    getHighScores(gameId),
    getGameSettings(gameId),
  ]);

  return (
    <div className="space-y-4">
      <Link href="/games" className="muted">← ゲーム一覧</Link>
      <h1 className="h1">
        {game.emoji} {game.name}
      </h1>
      <GameHost gameId={gameId} highScore={stats.highScore} unit={game.scoreUnit} />
      <div className="card text-sm text-gray-600">
        <p>
          今日の獲得: <b>{stats.earnedToday}</b> / {settings.maxPerDay}pt（1回の上限 {settings.maxPerPlay}pt）
        </p>
        {game.settingsFields.map((f) => (
          <p key={f.key}>
            {f.label}: {settings[f.key]}
            {f.unit}
          </p>
        ))}
      </div>
      <section className="card">
        <h2 className="h2 mb-2">🏆 ハイスコア</h2>
        {ranking.length === 0 ? (
          <p className="muted">まだ記録がありません</p>
        ) : (
          <ol className="space-y-1 text-sm">
            {ranking.map((r, i) => (
              <li key={r.userId} className={`flex justify-between ${r.userId === user.id ? "font-bold text-brand-600" : ""}`}>
                <span>
                  {i + 1}. {r.nickname}
                </span>
                <span className="tabular-nums">
                  {r.score.toLocaleString()}
                  {game.scoreUnit}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
