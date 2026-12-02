import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { placeBet, validateBetAmount, getPredictionForUser } from "@/server/predictions";
import { balanceOf, createOpenPrediction, createUser, ledgerSum, resetDb } from "./helpers";

beforeEach(resetDb);

describe("賭け金の検証", () => {
  it("1以上・所持ポイント以内の整数のみ", () => {
    expect(validateBetAmount("1", 100)).toBe(1);
    expect(validateBetAmount("100", 100)).toBe(100);
    expect(validateBetAmount(50, 100)).toBe(50);
    expect(() => validateBetAmount("101", 100)).toThrow(/所持ポイント/);
    for (const bad of ["0", "-5", "1.5", "1e2", "", "abc", " ", 1.5, -1, NaN, null, undefined]) {
      expect(() => validateBetAmount(bad, 100), String(bad)).toThrow();
    }
  });
});

describe("投票", () => {
  it("賭け金を引き、投票時のオッズを保存する", async () => {
    const u = await createUser(1000);
    const p = await createOpenPrediction(["2.5", "1.5"]);
    const bet = await placeBet(u.id, p.id, p.options[0].id, "300");
    expect(bet.amount).toBe(300);
    expect(bet.oddsBp).toBe(250);
    expect(await balanceOf(u.id)).toBe(700);
    expect(await ledgerSum(u.id)).toBe(700);
  });

  it("所持ポイントを超える賭けは不可", async () => {
    const u = await createUser(100);
    const p = await createOpenPrediction();
    await expect(placeBet(u.id, p.id, p.options[0].id, "101")).rejects.toThrow(/所持ポイント/);
    expect(await balanceOf(u.id)).toBe(100);
  });

  it("全額賭けは可能", async () => {
    const u = await createUser(100);
    const p = await createOpenPrediction();
    await placeBet(u.id, p.id, p.options[0].id, "100");
    expect(await balanceOf(u.id)).toBe(0);
  });

  it("締切後は投票不可", async () => {
    const u = await createUser(1000);
    const p = await createOpenPrediction(["2", "2"], -1000);
    await expect(placeBet(u.id, p.id, p.options[0].id, "10")).rejects.toThrow(/締切/);
  });

  it("下書きには投票不可", async () => {
    const u = await createUser(1000);
    const p = await createOpenPrediction();
    await prisma.prediction.update({ where: { id: p.id }, data: { status: "DRAFT" } });
    await expect(placeBet(u.id, p.id, p.options[0].id, "10")).rejects.toThrow();
  });

  it("同じ予想に2回は投票できない（同時に送っても1回だけ）", async () => {
    const u = await createUser(1000);
    const p = await createOpenPrediction();
    const results = await Promise.allSettled([
      placeBet(u.id, p.id, p.options[0].id, "100"),
      placeBet(u.id, p.id, p.options[1].id, "100"),
      placeBet(u.id, p.id, p.options[0].id, "100"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await balanceOf(u.id)).toBe(900);
    expect(await ledgerSum(u.id)).toBe(900);
  });

  it("別の予想の選択肢IDは拒否", async () => {
    const u = await createUser(1000);
    const p1 = await createOpenPrediction();
    const p2 = await createOpenPrediction();
    await expect(placeBet(u.id, p1.id, p2.options[0].id, "10")).rejects.toThrow(/選択肢/);
  });

  it("締切前は他人の投票が見えず、締切後は全員分見える", async () => {
    const a = await createUser(1000);
    const b = await createUser(1000);
    const p = await createOpenPrediction();
    await placeBet(a.id, p.id, p.options[0].id, "10");
    await placeBet(b.id, p.id, p.options[1].id, "20");

    const before = await getPredictionForUser(p.id, a.id);
    expect(before!.betsPublic).toBe(false);
    expect(before!.bets).toHaveLength(0);
    expect(before!.myBet!.amount).toBe(10);

    await prisma.prediction.update({ where: { id: p.id }, data: { closesAt: new Date(Date.now() - 1) } });
    const after = await getPredictionForUser(p.id, a.id);
    expect(after!.betsPublic).toBe(true);
    expect(after!.bets).toHaveLength(2);
  });
});
