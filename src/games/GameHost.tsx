"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { finishPlayAction, startPlayAction } from "@/app/actions/user";
import type { FinishResult } from "@/server/games";
import { GAME_COMPONENTS } from "./clientRegistry";

/** プレイ開始/終了のサーバー通信と結果表示を共通化（各ゲームはゲーム本体だけ作ればよい） */
export function GameHost({ gameId, highScore: initialHigh, unit }: { gameId: string; highScore: number; unit: string }) {
  const Game = GAME_COMPONENTS[gameId];
  const router = useRouter();
  const playId = useRef<string | null>(null);
  const [highScore, setHighScore] = useState(initialHigh);
  const [last, setLast] = useState<FinishResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setError(null);
    setLast(null);
    const r = await startPlayAction(gameId);
    if (!r.playId) {
      setError(r.error ?? "開始できませんでした");
      return false;
    }
    playId.current = r.playId;
    return true;
  }, [gameId]);

  const finish = useCallback(
    async (result: unknown) => {
      const id = playId.current;
      playId.current = null;
      if (!id) return { error: "プレイが開始されていません" };
      const r = await finishPlayAction(id, result);
      if (r.result) {
        setLast(r.result);
        setHighScore(r.result.highScore);
        router.refresh(); // ヘッダーの残高を更新
      } else setError(r.error ?? "送信に失敗しました");
      return r;
    },
    [router],
  );

  if (!Game) return <p className="card muted">このゲームは準備中です</p>;
  return (
    <div className="space-y-3">
      <Game start={start} finish={finish} highScore={highScore} />
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{error}</p>}
      {last && (
        <div className="card text-center">
          <p className="muted">
            記録 {last.score.toLocaleString()}
            {unit}
            {last.isHighScore && <b className="ml-1 text-pink-600">ハイスコア更新!</b>}
          </p>
          <p className="text-3xl font-black text-amber-600">+{last.reward}pt</p>
          {last.message && <p className="mt-1 text-xs text-gray-500">{last.message}</p>}
        </div>
      )}
    </div>
  );
}
