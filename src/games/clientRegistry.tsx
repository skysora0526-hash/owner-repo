"use client";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { GameComponentProps } from "./clientTypes";

/** ゲームID → 画面コンポーネント。新しいゲームはここに1行追加 */
export const GAME_COMPONENTS: Record<string, ComponentType<GameComponentProps>> = {
  runner: dynamic(() => import("./runner/RunnerGame"), { ssr: false, loading: () => <p className="muted">読み込み中…</p> }),
};
