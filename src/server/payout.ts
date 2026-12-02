/**
 * 配当ロジック（このファイルだけ差し替えれば方式を変えられる）。
 * 現在: 固定オッズ方式 — 配当 = floor(賭け金 × 投票時オッズ)、外れは 0。
 * 例えばパリミュチュエル方式にしたい場合は PayoutStrategy を実装して payoutStrategy を差し替える。
 */
import { payoutFor } from "@/lib/odds";

export interface SettlementBet {
  id: string;
  optionId: string;
  amount: number;
  /** 投票時に保存したオッズ(×100) */
  oddsBp: number;
}

export interface Settlement {
  betId: string;
  won: boolean;
  /** 払い戻すポイント（賭け金込み）。外れは 0 */
  payout: number;
}

export interface PayoutStrategy {
  name: string;
  settle(bets: SettlementBet[], winningOptionId: string): Settlement[];
}

export const fixedOddsStrategy: PayoutStrategy = {
  name: "fixed-odds",
  settle(bets, winningOptionId) {
    return bets.map((b) => {
      const won = b.optionId === winningOptionId;
      return { betId: b.id, won, payout: won ? payoutFor(b.amount, b.oddsBp) : 0 };
    });
  },
};

export const payoutStrategy: PayoutStrategy = fixedOddsStrategy;
