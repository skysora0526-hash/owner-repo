/** ゲーム固有の設定項目（管理画面に自動で入力欄が出る） */
export interface GameSettingField {
  key: string;
  label: string;
  default: number;
  min: number;
  max?: number;
  unit?: string;
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

/**
 * ミニゲーム定義。サーバーでも読み込むので React などのクライアント専用コードは入れない。
 * 画面側のコンポーネントは src/games/clientRegistry.tsx に登録する。
 */
export interface GameDefinition<R = unknown> {
  id: string;
  name: string;
  description: string;
  emoji: string;
  /** スコア表示の単位（例: "m"） */
  scoreUnit: string;
  /** ゲーム固有の報酬設定。共通の maxPerPlay / maxPerDay はフレームワーク側で自動追加 */
  settingsFields: GameSettingField[];
  /** 共通上限の既定値 */
  defaultLimits: { maxPerPlay: number; maxPerDay: number };
  /** クライアントから届いた結果を検証・整形。不正な形なら null */
  parseResult(raw: unknown): R | null;
  /** ハイスコア用の数値 */
  score(result: R): number;
  /** サーバーで計測したプレイ時間と照らして不自然でないか */
  verify(result: R, elapsedMs: number): VerifyResult;
  /** 上限を適用する前の素の報酬 */
  calcReward(result: R, settings: Record<string, number>): number;
}

export const COMMON_LIMIT_FIELDS = (d: { maxPerPlay: number; maxPerDay: number }): GameSettingField[] => [
  { key: "maxPerPlay", label: "1回あたりの最大獲得pt", default: d.maxPerPlay, min: 0, unit: "pt" },
  { key: "maxPerDay", label: "1日あたりの最大獲得pt", default: d.maxPerDay, min: 0, unit: "pt" },
];
