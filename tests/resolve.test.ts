import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { cancelPrediction, createPrediction, placeBet, resolvePrediction, updatePrediction } from "@/server/predictions";
import { balanceOf, createOpenPrediction, createUser, ledgerSum, resetDb } from "./helpers";

beforeEach(resetDb);

describe("結果確定と配当", () => {
  it("当たりに floor(賭け金×投票時オッズ) を付与、外れは0", async () => {
    const a = await createUser(1000);
    const b = await createUser(1000);
    const c = await createUser(1000);
    const p = await createOpenPrediction(["2.5", "1.33"]);
    await placeBet(a.id, p.id, p.options[0].id, "100"); // 当たり → 250
    await placeBet(b.id, p.id, p.options[1].id, "200"); // 外れ
    await placeBet(c.id, p.id, p.options[0].id, "33"); // 当たり → 82 (82.5)

    const r = await resolvePrediction(p.id, p.options[0].id);
    expect(r).toEqual({ betCount: 3, winners: 2, totalPayout: 332 });
    expect(await balanceOf(a.id)).toBe(1150);
    expect(await balanceOf(b.id)).toBe(800);
    expect(await balanceOf(c.id)).toBe(1049);
    for (const u of [a, b, c]) expect(await ledgerSum(u.id)).toBe(await balanceOf(u.id));

    const bets = await prisma.bet.findMany({ where: { predictionId: p.id } });
    expect(bets.find((x) => x.userId === b.id)!.status).toBe("LOST");
    expect(bets.find((x) => x.userId === a.id)!.payout).toBe(250);
  });

  it("配当は投票レコードに保存したオッズで計算する", async () => {
    const a = await createUser(1000);
    const p = await createOpenPrediction(["2.0", "2.0"]);
    await placeBet(a.id, p.id, p.options[0].id, "100");
    // 何らかの理由で選択肢のオッズが変わっても、投票時のオッズが使われる
    await prisma.predictionOption.update({ where: { id: p.options[0].id }, data: { oddsBp: 1000 } });
    await resolvePrediction(p.id, p.options[0].id);
    expect(await balanceOf(a.id)).toBe(1100);
  });

  it("2回確定しても二重付与されない", async () => {
    const a = await createUser(1000);
    const p = await createOpenPrediction(["3", "1.5"]);
    await placeBet(a.id, p.id, p.options[0].id, "100");
    await resolvePrediction(p.id, p.options[0].id);
    await expect(resolvePrediction(p.id, p.options[0].id)).rejects.toThrow(/確定/);
    await expect(resolvePrediction(p.id, p.options[1].id)).rejects.toThrow();
    expect(await balanceOf(a.id)).toBe(1200);
  });

  it("同時に確定を実行しても配当は1回だけ", async () => {
    const a = await createUser(1000);
    const p = await createOpenPrediction(["3", "1.5"]);
    await placeBet(a.id, p.id, p.options[0].id, "100");
    const results = await Promise.allSettled([
      resolvePrediction(p.id, p.options[0].id),
      resolvePrediction(p.id, p.options[0].id),
      resolvePrediction(p.id, p.options[0].id),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await balanceOf(a.id)).toBe(1200);
    expect(await prisma.pointLedger.count({ where: { userId: a.id, source: "PAYOUT" } })).toBe(1);
  });

  it("中止すると全員の賭け金が返る。中止後の確定は不可", async () => {
    const a = await createUser(1000);
    const b = await createUser(500);
    const p = await createOpenPrediction();
    await placeBet(a.id, p.id, p.options[0].id, "300");
    await placeBet(b.id, p.id, p.options[1].id, "500");
    await cancelPrediction(p.id);
    expect(await balanceOf(a.id)).toBe(1000);
    expect(await balanceOf(b.id)).toBe(500);
    await expect(cancelPrediction(p.id)).rejects.toThrow();
    await expect(resolvePrediction(p.id, p.options[0].id)).rejects.toThrow();
    expect(await balanceOf(a.id)).toBe(1000);
  });

  it("公開後はオッズ・選択肢を変更できない", async () => {
    const p = await createPrediction(
      { title: "t", description: "", closesAt: new Date(Date.now() + 3600_000), options: [{ label: "A", odds: "2" }, { label: "B", odds: "2" }] },
      true,
    );
    await updatePrediction(p.id, {
      title: "t2",
      description: "",
      closesAt: new Date(Date.now() + 7200_000),
      options: [{ label: "A", odds: "50" }, { label: "B", odds: "50" }],
    });
    const opts = await prisma.predictionOption.findMany({ where: { predictionId: p.id } });
    expect(opts.map((o) => o.oddsBp)).toEqual([200, 200]);
    expect((await prisma.prediction.findUniqueOrThrow({ where: { id: p.id } })).title).toBe("t2");
  });

  it("下書きならオッズを変更できる。不正なオッズは拒否", async () => {
    const base = { title: "t", description: "", closesAt: new Date(Date.now() + 3600_000) };
    const p = await createPrediction({ ...base, options: [{ label: "A", odds: "2" }, { label: "B", odds: "2" }] }, false);
    await updatePrediction(p.id, { ...base, options: [{ label: "A", odds: "1.01" }, { label: "B", odds: "9.99" }] });
    const opts = await prisma.predictionOption.findMany({ where: { predictionId: p.id }, orderBy: { sortOrder: "asc" } });
    expect(opts.map((o) => o.oddsBp)).toEqual([101, 999]);
    await expect(
      updatePrediction(p.id, { ...base, options: [{ label: "A", odds: "1.00" }, { label: "B", odds: "2" }] }),
    ).rejects.toThrow(/1.01/);
    await expect(createPrediction({ ...base, options: [{ label: "A", odds: "2" }] }, false)).rejects.toThrow(/2つ以上/);
  });
});
