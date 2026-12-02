import type { GameDefinition } from "../types";
import { runnerMaxDistance } from "./physics";

export interface RunnerResult {
  distance: number; // m（整数）
}

/** 通信遅延などを見込んだ余裕 */
const SLACK_SEC = 3;
const SLACK_RATIO = 1.05;

export const runnerGame: GameDefinition<RunnerResult> = {
  id: "runner",
  name: "ネコダッシュ",
  description: "自動で走るネコをジャンプさせて、植木鉢やカラスをよけよう。遠くまで走るほどポイントゲット!",
  emoji: "🐈",
  scoreUnit: "m",
  settingsFields: [{ key: "ptPer100m", label: "100mあたりの獲得pt", default: 10, min: 0, unit: "pt" }],
  defaultLimits: { maxPerPlay: 300, maxPerDay: 1000 },

  parseResult(raw) {
    if (typeof raw !== "object" || raw === null) return null;
    const d = (raw as Record<string, unknown>).distance;
    if (typeof d !== "number" || !Number.isFinite(d) || d < 0 || d > 1_000_000) return null;
    return { distance: Math.floor(d) };
  },
  score: (r) => r.distance,
  verify(r, elapsedMs) {
    const max = runnerMaxDistance(elapsedMs / 1000 + SLACK_SEC) * SLACK_RATIO;
    if (r.distance > max) {
      return { ok: false, reason: `プレイ時間に対して距離が不自然です (${r.distance}m / ${Math.round(elapsedMs / 1000)}秒)` };
    }
    return { ok: true };
  },
  calcReward(r, s) {
    return Math.floor(r.distance / 100) * (s.ptPer100m ?? 0);
  },
};
