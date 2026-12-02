import type { FinishResult } from "@/server/games";

/** ゲーム画面コンポーネントが受け取る props（全ゲーム共通） */
export interface GameComponentProps {
  /** サーバーでプレイを開始。成功したら true（ここから時間計測が始まる） */
  start: () => Promise<boolean>;
  /** 結果をサーバーへ送信。報酬はサーバーが計算する */
  finish: (result: unknown) => Promise<{ result?: FinishResult; error?: string }>;
  highScore: number;
}
