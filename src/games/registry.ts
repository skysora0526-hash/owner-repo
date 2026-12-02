import type { GameDefinition } from "./types";
import { runnerGame } from "./runner/definition";

/**
 * ミニゲームのレジストリ（サーバー/クライアント共通）。
 * 新しいゲームを追加する手順:
 *  1. src/games/<id>/definition.ts に GameDefinition を実装
 *  2. ここの GAMES に追加
 *  3. src/games/clientRegistry.tsx に画面コンポーネントを登録
 * ポイント付与・上限チェック・ハイスコア・管理画面の設定欄は自動で使い回される。
 */
export const GAMES: GameDefinition<any>[] = [runnerGame];

export function getGame(id: string): GameDefinition<any> | undefined {
  return GAMES.find((g) => g.id === id);
}
