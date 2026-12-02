import { describe, expect, it } from "vitest";
import { parseOdds, payoutFor, formatOdds } from "@/lib/odds";
import { fixedOddsStrategy } from "@/server/payout";

describe("オッズの入力", () => {
  it("小数第2位までを ×100 の整数に変換", () => {
    expect(parseOdds("2.5")).toBe(250);
    expect(parseOdds("2.50")).toBe(250);
    expect(parseOdds("1.01")).toBe(101);
    expect(parseOdds("10")).toBe(1000);
    expect(parseOdds(" 3.33 ")).toBe(333);
  });
  it("1.01 未満・小数第3位以降・不正な形式は拒否", () => {
    for (const s of ["1", "1.00", "0.99", "1.005", "2.555", "-2", "abc", "", "2.", ".5", "1e2"]) {
      expect(parseOdds(s), s).toBeNull();
    }
  });
  it("表示", () => {
    expect(formatOdds(250)).toBe("2.50");
  });
});

describe("固定オッズの配当計算", () => {
  it("配当 = floor(賭け金 × オッズ)（賭け金込み）", () => {
    expect(payoutFor(100, 250)).toBe(250);
    expect(payoutFor(3, 101)).toBe(3); // 3.03 → 3
    expect(payoutFor(99, 133)).toBe(131); // 131.67 → 131
    expect(payoutFor(1, 199)).toBe(1);
    expect(payoutFor(7, 333)).toBe(23); // 23.31 → 23
  });
  it("浮動小数の誤差が出ない（1.15 × 100 = 115）", () => {
    // 浮動小数だと 1.15*100 = 114.99999… → floor で 114 になってしまうケース
    expect(payoutFor(100, 115)).toBe(115);
    expect(payoutFor(1000, 229)).toBe(2290);
  });
  it("当たりだけに配当、外れは 0", () => {
    const res = fixedOddsStrategy.settle(
      [
        { id: "a", optionId: "o1", amount: 100, oddsBp: 250 },
        { id: "b", optionId: "o2", amount: 200, oddsBp: 150 },
        { id: "c", optionId: "o1", amount: 33, oddsBp: 300 },
      ],
      "o1",
    );
    expect(res).toEqual([
      { betId: "a", won: true, payout: 250 },
      { betId: "b", won: false, payout: 0 },
      { betId: "c", won: true, payout: 99 },
    ]);
  });
});
