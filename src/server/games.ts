import { prisma, transaction } from "./db";
import { AppError } from "./errors";
import { grantPoints, PointSource } from "./points";
import { getGameSettings } from "./settings";
import { getGame } from "@/games/registry";
import { jstStartOfDay } from "@/lib/time";

/** プレイ開始。開始時刻はサーバーで記録し、終了時の不正チェックに使う */
export async function startPlay(userId: string, gameId: string) {
  if (!getGame(gameId)) throw new AppError("ゲームが見つかりません");
  // 放置された未終了プレイは掃除（同時に大量に開始されるのを防ぐ）
  await prisma.gamePlay.updateMany({
    where: { userId, status: "STARTED", startedAt: { lt: new Date(Date.now() - 3 * 3600_000) } },
    data: { status: "REJECTED", note: "未終了のまま期限切れ" },
  });
  const play = await prisma.gamePlay.create({ data: { userId, gameId } });
  return { playId: play.id };
}

export interface FinishResult {
  score: number;
  reward: number;
  /** 報酬が減った/0になった理由 */
  message: string | null;
  isHighScore: boolean;
  highScore: number;
}

/**
 * プレイ終了 → 検証 → 報酬計算 → 上限適用 → grantPoints。
 * ゲーム固有の処理は GameDefinition に任せ、それ以外は全ゲーム共通。
 */
export async function finishPlay(userId: string, playId: string, rawResult: unknown, now = new Date()): Promise<FinishResult> {
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GamePlay" WHERE id = ${playId} FOR UPDATE`;
    const play = await tx.gamePlay.findUnique({ where: { id: playId } });
    if (!play || play.userId !== userId) throw new AppError("プレイ記録が見つかりません");
    if (play.status !== "STARTED") throw new AppError("このプレイは終了済みです");
    const game = getGame(play.gameId);
    if (!game) throw new AppError("ゲームが見つかりません");

    const result = game.parseResult(rawResult);
    if (!result) throw new AppError("結果データが不正です");
    const score = game.score(result);
    const elapsedMs = now.getTime() - play.startedAt.getTime();

    const prevBest = await tx.gamePlay.aggregate({
      where: { userId, gameId: play.gameId, status: "FINISHED" },
      _max: { score: true },
    });

    const check = game.verify(result, elapsedMs);
    if (!check.ok) {
      await tx.gamePlay.update({
        where: { id: playId },
        data: { status: "REJECTED", finishedAt: now, score, reward: 0, note: check.reason },
      });
      return { score, reward: 0, message: check.reason, isHighScore: false, highScore: prevBest._max.score ?? 0 };
    }

    const settings = await getGameSettings(play.gameId, tx);
    const raw = Math.max(0, Math.floor(game.calcReward(result, settings)));
    let reward = Math.min(raw, settings.maxPerPlay);
    let message: string | null = raw > reward ? `1回の上限(${settings.maxPerPlay}pt)に達しました` : null;

    const today = await tx.pointLedger.aggregate({
      where: {
        userId,
        source: PointSource.MINIGAME,
        createdAt: { gte: jstStartOfDay(now) },
        meta: { path: ["gameId"], equals: play.gameId },
      },
      _sum: { amount: true },
    });
    const remaining = Math.max(0, settings.maxPerDay - (today._sum.amount ?? 0));
    if (reward > remaining) {
      reward = remaining;
      message = `今日の獲得上限(${settings.maxPerDay}pt)に達しました`;
    }

    await tx.gamePlay.update({ where: { id: playId }, data: { status: "FINISHED", finishedAt: now, score, reward } });
    if (reward > 0) {
      await grantPoints(tx, {
        userId,
        amount: reward,
        source: PointSource.MINIGAME,
        reason: `${game.name}: ${score}${game.scoreUnit}`,
        meta: { gameId: play.gameId, playId, score },
        idempotencyKey: `minigame:${playId}`,
      });
    }
    const best = prevBest._max.score ?? 0;
    return { score, reward, message, isHighScore: score > best, highScore: Math.max(score, best) };
  });
}

export async function getHighScores(gameId: string, limit = 10) {
  const rows = await prisma.gamePlay.groupBy({
    by: ["userId"],
    where: { gameId, status: "FINISHED" },
    _max: { score: true },
    orderBy: { _max: { score: "desc" } },
    take: limit,
  });
  const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: { id: true, nickname: true } });
  return rows.map((r) => ({
    userId: r.userId,
    nickname: users.find((u) => u.id === r.userId)?.nickname ?? "?",
    score: r._max.score ?? 0,
  }));
}

export async function getMyGameStats(userId: string, gameId: string) {
  const [best, today] = await Promise.all([
    prisma.gamePlay.aggregate({ where: { userId, gameId, status: "FINISHED" }, _max: { score: true } }),
    prisma.pointLedger.aggregate({
      where: { userId, source: PointSource.MINIGAME, createdAt: { gte: jstStartOfDay() }, meta: { path: ["gameId"], equals: gameId } },
      _sum: { amount: true },
    }),
  ]);
  return { highScore: best._max.score ?? 0, earnedToday: today._sum.amount ?? 0 };
}
