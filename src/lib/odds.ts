/**
 * オッズは「×100 の整数」(basis point) で保持して浮動小数の誤差を避ける。
 * 2.5倍 → 250。最低 1.01 倍 → 101。
 */
export const MIN_ODDS_BP = 101;
export const MAX_ODDS_BP = 100_000; // 1000倍

/** "2.5" / "2.50" → 250。不正なら null */
export function parseOdds(input: string): number | null {
  const s = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [int, frac = ""] = s.split(".");
  const bp = Number(int) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(bp) || bp < MIN_ODDS_BP || bp > MAX_ODDS_BP) return null;
  return bp;
}

export function formatOdds(bp: number): string {
  return (bp / 100).toFixed(2);
}

/** 当たった場合の戻り = floor(賭け金 × オッズ)。整数演算のみ */
export function payoutFor(amount: number, oddsBp: number): number {
  return Math.floor((amount * oddsBp) / 100);
}
