import { AppError } from "@/server/errors";

export type ActionState = { error?: string; ok?: string } | null;

/** AppError は日本語メッセージとして返し、それ以外はログに出して汎用メッセージ */
export function toErrorState(e: unknown): ActionState {
  if (e instanceof AppError) return { error: e.message };
  // redirect() などの Next.js 内部例外はそのまま投げ直す
  if (e && typeof e === "object" && "digest" in e) throw e;
  console.error(e);
  return { error: "エラーが発生しました。時間をおいて再度お試しください" };
}

export const str = (fd: FormData, key: string) => String(fd.get(key) ?? "");
