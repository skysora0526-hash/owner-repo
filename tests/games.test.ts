import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { finishPlay, startPlay } from "@/server/games";
import { updateGameSettings } from "@/server/settings";
import { runnerGame } from "@/games/runner/definition";
import { runnerMaxDistance } from "@/games/runner/physics";
import { balanceOf, createUser, resetDb } from "./helpers";

beforeEach(resetDb);

/** startedAt を過去にずらして「elapsedSec 秒プレイした」状態にする */
async function playFor(userId: string, elapsedSec: number) {
  const { playId } = await startPlay(userId, "runner");
  await prisma.gamePlay.update({ where: { id: playId }, data: { startedAt: new Date(Date.now() - elapsedSec * 1000) } });
  return playId;
}

describe("ランゲームの報酬計算", () => {
  it("100mごとに10pt（端数切り捨て）", () => {
    const s = { ptPer100m: 10 };
    expect(runnerGame.calcReward({ distance: 99 }, s)).toBe(0);
    expect(runnerGame.calcReward({ distance: 100 }, s)).toBe(10);
    expect(runnerGame.calcReward({ distance: 1234 }, s)).toBe(120);
  });
  it("プレイ時間に対して不自然な距離は不可", () => {
    expect(runnerGame.verify({ distance: Math.floor(runnerMaxDistance(60)) }, 60_000).ok).toBe(true);
    expect(runnerGame.verify({ distance: 100_000 }, 60_000).ok).toBe(false);
  });
  it("不正な形式の結果は拒否", () => {
    expect(runnerGame.parseResult({ distance: -1 })).toBeNull();
    expect(runnerGame.parseResult({ distance: "100" })).toBeNull();
    expect(runnerGame.parseResult(null)).toBeNull();
    expect(runnerGame.parseResult({ distance: 123.9 })).toEqual({ distance: 123 });
  });
});

describe("ミニゲーム報酬の付与", () => {
  it("報酬を付与し、ハイスコアを返す", async () => {
    const u = await createUser(0);
    const id = await playFor(u.id, 60);
    const r = await finishPlay(u.id, id, { distance: 1000 });
    expect(r).toMatchObject({ score: 1000, reward: 100, isHighScore: true, highScore: 1000 });
    expect(await balanceOf(u.id)).toBe(100);
  });

  it("同じプレイは2回終了できない", async () => {
    const u = await createUser(0);
    const id = await playFor(u.id, 60);
    await finishPlay(u.id, id, { distance: 1000 });
    await expect(finishPlay(u.id, id, { distance: 1000 })).rejects.toThrow(/終了済み/);
    expect(await balanceOf(u.id)).toBe(100);
  });

  it("他人のプレイは終了できない", async () => {
    const a = await createUser(0);
    const b = await createUser(0);
    const id = await playFor(a.id, 60);
    await expect(finishPlay(b.id, id, { distance: 100 })).rejects.toThrow();
  });

  it("1回あたりの上限", async () => {
    await updateGameSettings("runner", { ptPer100m: 10, maxPerPlay: 50, maxPerDay: 1000 });
    const u = await createUser(0);
    const r = await finishPlay(u.id, await playFor(u.id, 120), { distance: 2000 });
    expect(r.reward).toBe(50);
    expect(r.message).toMatch(/1回の上限/);
  });

  it("1日あたりの上限", async () => {
    await updateGameSettings("runner", { ptPer100m: 10, maxPerPlay: 300, maxPerDay: 250 });
    const u = await createUser(0);
    expect((await finishPlay(u.id, await playFor(u.id, 120), { distance: 2000 })).reward).toBe(200);
    const r2 = await finishPlay(u.id, await playFor(u.id, 120), { distance: 2000 });
    expect(r2.reward).toBe(50);
    expect(r2.message).toMatch(/今日の獲得上限/);
    expect((await finishPlay(u.id, await playFor(u.id, 120), { distance: 2000 })).reward).toBe(0);
    expect(await balanceOf(u.id)).toBe(250);
  });

  it("不自然な距離は付与しない", async () => {
    const u = await createUser(0);
    const r = await finishPlay(u.id, await playFor(u.id, 5), { distance: 5000 });
    expect(r.reward).toBe(0);
    expect(r.message).toMatch(/不自然/);
    expect(await balanceOf(u.id)).toBe(0);
    expect((await prisma.gamePlay.findFirstOrThrow()).status).toBe("REJECTED");
  });
});
