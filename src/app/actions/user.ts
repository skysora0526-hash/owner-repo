"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/session";
import { placeBet } from "@/server/predictions";
import { claimLoginBonus } from "@/server/bonus";
import { requestExchange } from "@/server/shop";
import { finishPlay, startPlay, type FinishResult } from "@/server/games";
import { AppError } from "@/server/errors";
import { str, toErrorState, type ActionState } from "./result";

export async function placeBetAction(predictionId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await requireUser();
    const optionId = str(fd, "optionId");
    if (!optionId) return { error: "選択肢を選んでください" };
    // 賭け金・オッズはサーバー側で検証・決定する
    await placeBet(user.id, predictionId, optionId, str(fd, "amount"));
    revalidatePath("/", "layout");
    return { ok: "投票しました!" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function claimBonusAction(_: ActionState): Promise<ActionState> {
  try {
    const user = await requireUser();
    const r = await claimLoginBonus(user.id);
    revalidatePath("/", "layout");
    return r.claimed ? { ok: `ログインボーナス +${r.amount}pt!` } : { error: "今日はもう受け取りました" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function exchangeAction(prizeId: string, _: ActionState): Promise<ActionState> {
  try {
    const user = await requireUser();
    await requestExchange(user.id, prizeId);
    revalidatePath("/", "layout");
    return { ok: "交換を申請しました。管理者の対応をお待ちください" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function startPlayAction(gameId: string): Promise<{ playId?: string; error?: string }> {
  try {
    const user = await requireUser();
    return await startPlay(user.id, gameId);
  } catch (e) {
    return { error: e instanceof AppError ? e.message : "開始できませんでした" };
  }
}

export async function finishPlayAction(
  playId: string,
  result: unknown,
): Promise<{ result?: FinishResult; error?: string }> {
  try {
    const user = await requireUser();
    const r = await finishPlay(user.id, playId, result);
    revalidatePath("/", "layout");
    return { result: r };
  } catch (e) {
    return { error: e instanceof AppError ? e.message : "結果を送信できませんでした" };
  }
}
