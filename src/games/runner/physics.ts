/**
 * ランゲームの速度モデル。クライアントのゲームループとサーバーの不正チェックで共通利用する。
 * 速度 v(t) = min(V0 + A*t, VMAX)  [m/s]
 */
export const RUNNER = {
  PX_PER_M: 20,
  V0: 12, // 初速 m/s
  A: 0.3, // 加速度 m/s^2
  VMAX: 40, // 最高速 m/s
};

export function runnerSpeed(tSec: number): number {
  return Math.min(RUNNER.V0 + RUNNER.A * tSec, RUNNER.VMAX);
}

/** t 秒間で到達しうる最大距離 [m] */
export function runnerMaxDistance(tSec: number): number {
  const { V0, A, VMAX } = RUNNER;
  if (tSec <= 0) return 0;
  const tMax = (VMAX - V0) / A;
  if (tSec <= tMax) return V0 * tSec + 0.5 * A * tSec * tSec;
  return V0 * tMax + 0.5 * A * tMax * tMax + VMAX * (tSec - tMax);
}
