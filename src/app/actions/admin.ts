"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/session";
import {
  cancelPrediction,
  createPrediction,
  deleteDraftPrediction,
  publishPrediction,
  resolvePrediction,
  updatePrediction,
  type PredictionInput,
} from "@/server/predictions";
import { createPrize, deletePrize, processExchange, updatePrize, type PrizeInput } from "@/server/shop";
import { adminAdjustPoints, setRole } from "@/server/admin";
import { adminResetPassword } from "@/server/auth";
import { gameSettingFields, updateGameSettings, updateSettings } from "@/server/settings";
import { AppError } from "@/server/errors";
import { parseJstLocalInput } from "@/lib/time";
import { str, toErrorState, type ActionState } from "./result";

function predictionInput(fd: FormData): PredictionInput {
  const labels = fd.getAll("optionLabel").map(String);
  const odds = fd.getAll("optionOdds").map(String);
  return {
    title: str(fd, "title"),
    description: str(fd, "description"),
    closesAt: parseJstLocalInput(str(fd, "closesAt")),
    options: labels.map((label, i) => ({ label, odds: odds[i] ?? "" })),
  };
}

const done = () => revalidatePath("/", "layout");

export async function createPredictionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    await requireAdmin();
    const p = await createPrediction(predictionInput(fd), str(fd, "intent") === "publish");
    id = p.id;
    done();
  } catch (e) {
    return toErrorState(e);
  }
  redirect(`/admin/predictions/${id}`);
}

export async function updatePredictionAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    await updatePrediction(id, predictionInput(fd));
    done();
    return { ok: "保存しました" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function publishPredictionAction(id: string, _: ActionState): Promise<ActionState> {
  try {
    await requireAdmin();
    await publishPrediction(id);
    done();
    return { ok: "公開しました（以降オッズは変更できません）" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function resolvePredictionAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    const optionId = str(fd, "optionId");
    if (!optionId) return { error: "正解の選択肢を選んでください" };
    const r = await resolvePrediction(id, optionId);
    done();
    return { ok: `確定しました: 投票${r.betCount}件 / 的中${r.winners}件 / 配当合計${r.totalPayout}pt` };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function cancelPredictionAction(id: string, _: ActionState): Promise<ActionState> {
  try {
    await requireAdmin();
    const r = await cancelPrediction(id);
    done();
    return { ok: `中止しました（${r.refunded}件の賭け金を返却）` };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function deletePredictionAction(id: string, _: ActionState): Promise<ActionState> {
  try {
    await requireAdmin();
    await deleteDraftPrediction(id);
    done();
  } catch (e) {
    return toErrorState(e);
  }
  redirect("/admin/predictions");
}

function prizeInput(fd: FormData): PrizeInput {
  return { name: str(fd, "name"), description: str(fd, "description"), cost: str(fd, "cost"), stock: str(fd, "stock") };
}

export async function savePrizeAction(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    if (id) await updatePrize(id, prizeInput(fd));
    else await createPrize(prizeInput(fd));
    done();
    return { ok: "保存しました" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function deletePrizeAction(id: string, _: ActionState): Promise<ActionState> {
  try {
    await requireAdmin();
    await deletePrize(id);
    done();
    return { ok: "削除しました" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function processExchangeAction(id: string, action: "DONE" | "REJECTED", _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    await processExchange(id, action, str(fd, "note"));
    done();
    return { ok: action === "DONE" ? "対応済みにしました" : "却下してポイントを返却しました" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function adjustPointsAction(userId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const admin = await requireAdmin();
    const r = await adminAdjustPoints(admin.id, userId, str(fd, "amount"), str(fd, "reason"));
    done();
    return { ok: `調整しました（残高 ${r.balance}pt）` };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function resetPasswordAction(userId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    await adminResetPassword(userId, str(fd, "password"));
    return { ok: "パスワードを再設定しました。本人に新しいパスワードを伝えてください" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function setRoleAction(userId: string, role: "USER" | "ADMIN", _: ActionState): Promise<ActionState> {
  try {
    const admin = await requireAdmin();
    await setRole(userId, role, admin.id);
    done();
    return { ok: "権限を変更しました" };
  } catch (e) {
    return toErrorState(e);
  }
}

function intField(fd: FormData, key: string, label: string, min = 0): number {
  const s = str(fd, key).trim();
  if (!/^\d+$/.test(s) || Number(s) < min) throw new AppError(`${label}は${min}以上の整数にしてください`);
  return Number(s);
}

export async function saveSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    const inviteCode = str(fd, "inviteCode").trim();
    if (inviteCode.length < 4) throw new AppError("招待コードは4文字以上にしてください");
    await updateSettings({
      initialPoints: intField(fd, "initialPoints", "初期ポイント"),
      loginBonus: intField(fd, "loginBonus", "ログインボーナス"),
      inviteCode,
    });
    done();
    return { ok: "保存しました" };
  } catch (e) {
    return toErrorState(e);
  }
}

export async function saveGameSettingsAction(gameId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    const values: Record<string, number> = {};
    for (const f of gameSettingFields(gameId)) {
      const v = intField(fd, f.key, f.label, f.min);
      if (f.max !== undefined && v > f.max) throw new AppError(`${f.label}は${f.max}以下にしてください`);
      values[f.key] = v;
    }
    await updateGameSettings(gameId, values);
    done();
    return { ok: "保存しました" };
  } catch (e) {
    return toErrorState(e);
  }
}
