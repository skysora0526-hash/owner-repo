import type { Prediction, PredictionStatus } from "@prisma/client";
import { prisma, transaction, isUniqueViolation, type Tx } from "./db";
import { AppError } from "./errors";
import { grantPoints, PointSource } from "./points";
import { payoutStrategy } from "./payout";
import { parseOdds } from "@/lib/odds";

// ---------- 入力検証 ----------

export interface PredictionInput {
  title: string;
  description: string;
  closesAt: Date | null;
  options: { label: string; odds: string }[];
}

export interface ValidPrediction {
  title: string;
  description: string;
  closesAt: Date;
  options: { label: string; oddsBp: number }[];
}

export function validatePredictionInput(input: PredictionInput): ValidPrediction {
  const title = input.title.trim();
  if (!title) throw new AppError("タイトルを入力してください");
  if (title.length > 100) throw new AppError("タイトルは100文字以内にしてください");
  if (!input.closesAt || isNaN(input.closesAt.getTime())) throw new AppError("締切日時を入力してください");
  const options = input.options
    .map((o) => ({ label: o.label.trim(), odds: o.odds.trim() }))
    .filter((o) => o.label || o.odds);
  if (options.length < 2) throw new AppError("選択肢は2つ以上必要です");
  const labels = new Set<string>();
  const parsed = options.map((o, i) => {
    if (!o.label) throw new AppError(`選択肢${i + 1}の名前を入力してください`);
    if (labels.has(o.label)) throw new AppError(`選択肢「${o.label}」が重複しています`);
    labels.add(o.label);
    const oddsBp = parseOdds(o.odds);
    if (oddsBp === null) throw new AppError(`選択肢「${o.label}」のオッズは 1.01 以上・小数第2位までで入力してください`);
    return { label: o.label, oddsBp };
  });
  return { title, description: input.description.trim(), closesAt: input.closesAt, options: parsed };
}

/**
 * 賭け金の検証（サーバー側）。所持ポイント以内の整数、最低 1pt。
 * 文字列/数値どちらでも受けるが、小数・指数表記・負数は不可。
 */
export function validateBetAmount(raw: unknown, balance: number): number {
  const s = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d+$/.test(s)) throw new AppError("賭け金は1以上の整数で入力してください");
  const amount = Number(s);
  if (!Number.isSafeInteger(amount) || amount < 1) throw new AppError("賭け金は1以上の整数で入力してください");
  if (amount > balance) throw new AppError(`所持ポイント(${balance}pt)を超えて賭けることはできません`);
  return amount;
}

// ---------- 状態判定 ----------

export function isBettingOpen(p: Pick<Prediction, "status" | "closesAt">, now = new Date()): boolean {
  return p.status === "OPEN" && now < p.closesAt;
}

/** 他人の投票を公開してよいか（締切後 or 確定/中止後） */
export function isBetsPublic(p: Pick<Prediction, "status" | "closesAt">, now = new Date()): boolean {
  return p.status === "RESOLVED" || p.status === "CANCELLED" || (p.status === "OPEN" && now >= p.closesAt);
}

async function lockPrediction(tx: Tx, id: string) {
  // 投票・確定・中止が同時に走っても順番に処理されるよう行ロック
  await tx.$queryRaw`SELECT id FROM "Prediction" WHERE id = ${id} FOR UPDATE`;
  const p = await tx.prediction.findUnique({ where: { id }, include: { options: true } });
  if (!p) throw new AppError("予想が見つかりません");
  return p;
}

// ---------- 管理者操作 ----------

export async function createPrediction(input: PredictionInput, publish: boolean) {
  const v = validatePredictionInput(input);
  if (publish && v.closesAt <= new Date()) throw new AppError("締切日時は未来の日時にしてください");
  return prisma.prediction.create({
    data: {
      title: v.title,
      description: v.description,
      closesAt: v.closesAt,
      status: publish ? "OPEN" : "DRAFT",
      options: { create: v.options.map((o, i) => ({ ...o, sortOrder: i })) },
    },
  });
}

/**
 * 編集。下書き(DRAFT)なら選択肢・オッズも変更可。
 * 公開(OPEN)後はオッズ・選択肢は変更不可（タイトル・説明・締切のみ）。
 */
export async function updatePrediction(id: string, input: PredictionInput) {
  return transaction(async (tx) => {
    const p = await lockPrediction(tx, id);
    if (p.status === "DRAFT") {
      const v = validatePredictionInput(input);
      await tx.predictionOption.deleteMany({ where: { predictionId: id } });
      return tx.prediction.update({
        where: { id },
        data: {
          title: v.title,
          description: v.description,
          closesAt: v.closesAt,
          options: { create: v.options.map((o, i) => ({ ...o, sortOrder: i })) },
        },
      });
    }
    if (p.status === "OPEN") {
      const title = input.title.trim();
      if (!title) throw new AppError("タイトルを入力してください");
      if (!input.closesAt || isNaN(input.closesAt.getTime())) throw new AppError("締切日時を入力してください");
      return tx.prediction.update({
        where: { id },
        data: { title, description: input.description.trim(), closesAt: input.closesAt },
      });
    }
    throw new AppError("確定・中止済みの予想は編集できません");
  });
}

export async function publishPrediction(id: string) {
  return transaction(async (tx) => {
    const p = await lockPrediction(tx, id);
    if (p.status !== "DRAFT") throw new AppError("下書きの予想のみ公開できます");
    if (p.closesAt <= new Date()) throw new AppError("締切日時が過ぎています。締切を変更してから公開してください");
    if (p.options.length < 2) throw new AppError("選択肢は2つ以上必要です");
    return tx.prediction.update({ where: { id }, data: { status: "OPEN" } });
  });
}

export async function deleteDraftPrediction(id: string) {
  const res = await prisma.prediction.deleteMany({ where: { id, status: "DRAFT" } });
  if (res.count === 0) throw new AppError("削除できるのは下書きのみです");
}

/**
 * 結果確定: 正解の選択肢を決め、全投票を精算して配当を付与する。
 * 二重付与防止: (1) 行ロック + status=OPEN の確認、(2) 配当ごとに idempotencyKey=payout:<betId>
 */
export async function resolvePrediction(id: string, winningOptionId: string) {
  return transaction(async (tx) => {
    const p = await lockPrediction(tx, id);
    if (p.status !== "OPEN") throw new AppError("受付中の予想のみ結果を確定できます（確定済み・中止済みは不可）");
    const winner = p.options.find((o) => o.id === winningOptionId);
    if (!winner) throw new AppError("正解の選択肢が不正です");

    const bets = await tx.bet.findMany({ where: { predictionId: id, status: "PENDING" } });
    const settlements = payoutStrategy.settle(bets, winningOptionId);

    let totalPayout = 0;
    for (const s of settlements) {
      await tx.bet.update({
        where: { id: s.betId },
        data: { status: s.won ? "WON" : "LOST", payout: s.payout },
      });
      if (s.won && s.payout > 0) {
        const bet = bets.find((b) => b.id === s.betId)!;
        await grantPoints(tx, {
          userId: bet.userId,
          amount: s.payout,
          source: PointSource.PAYOUT,
          reason: `的中「${p.title}」→ ${winner.label}`,
          meta: { predictionId: id, betId: bet.id, oddsBp: bet.oddsBp, amount: bet.amount },
          idempotencyKey: `payout:${bet.id}`,
        });
        totalPayout += s.payout;
      }
    }
    await tx.prediction.update({
      where: { id },
      data: { status: "RESOLVED", resolvedOptionId: winningOptionId, resolvedAt: new Date() },
    });
    return { betCount: bets.length, winners: settlements.filter((s) => s.won).length, totalPayout };
  });
}

/** 中止: 全員の賭け金を返却（idempotencyKey=refund:<betId>） */
export async function cancelPrediction(id: string) {
  return transaction(async (tx) => {
    const p = await lockPrediction(tx, id);
    if (p.status !== "OPEN" && p.status !== "DRAFT") throw new AppError("確定・中止済みの予想は中止できません");
    const bets = await tx.bet.findMany({ where: { predictionId: id, status: "PENDING" } });
    for (const bet of bets) {
      await tx.bet.update({ where: { id: bet.id }, data: { status: "REFUNDED", payout: bet.amount } });
      await grantPoints(tx, {
        userId: bet.userId,
        amount: bet.amount,
        source: PointSource.REFUND,
        reason: `中止「${p.title}」の賭け金返却`,
        meta: { predictionId: id, betId: bet.id },
        idempotencyKey: `refund:${bet.id}`,
      });
    }
    await tx.prediction.update({ where: { id }, data: { status: "CANCELLED", resolvedAt: new Date() } });
    return { refunded: bets.length };
  });
}

// ---------- ユーザー操作 ----------

/**
 * 投票。オッズはDBの選択肢から取得して投票レコードに保存（クライアントの値は使わない）。
 */
export async function placeBet(userId: string, predictionId: string, optionId: string, rawAmount: unknown) {
  try {
    return await transaction(async (tx) => {
      const p = await lockPrediction(tx, predictionId);
      if (!isBettingOpen(p)) throw new AppError("この予想は投票を受け付けていません（締切済み）");
      const option = p.options.find((o) => o.id === optionId);
      if (!option) throw new AppError("選択肢が不正です");
      const existing = await tx.bet.findUnique({ where: { userId_predictionId: { userId, predictionId } } });
      if (existing) throw new AppError("この予想にはすでに投票済みです（変更・取消はできません）");

      const user = await tx.user.findUnique({ where: { id: userId }, select: { balance: true } });
      if (!user) throw new AppError("ユーザーが見つかりません");
      const amount = validateBetAmount(rawAmount, user.balance);

      const bet = await tx.bet.create({
        data: { userId, predictionId, optionId, amount, oddsBp: option.oddsBp },
      });
      await grantPoints(tx, {
        userId,
        amount: -amount,
        source: PointSource.BET,
        reason: `投票「${p.title}」→ ${option.label}`,
        meta: { predictionId, betId: bet.id, oddsBp: option.oddsBp },
        idempotencyKey: `bet:${bet.id}`,
      });
      return bet;
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError("この予想にはすでに投票済みです（変更・取消はできません）");
    throw e;
  }
}

// ---------- 表示用 ----------

const STATUS_ORDER: Record<PredictionStatus, number> = { OPEN: 0, DRAFT: 1, RESOLVED: 2, CANCELLED: 3 };

export async function listPredictionsForUser(userId: string) {
  const list = await prisma.prediction.findMany({
    where: { status: { in: ["OPEN", "RESOLVED", "CANCELLED"] } },
    include: {
      options: { orderBy: { sortOrder: "asc" } },
      bets: { where: { userId } },
      _count: { select: { bets: true } },
    },
    orderBy: { closesAt: "desc" },
    take: 100,
  });
  const now = new Date();
  return list.sort((a, b) => {
    const ao = isBettingOpen(a, now) ? 0 : 1;
    const bo = isBettingOpen(b, now) ? 0 : 1;
    if (ao !== bo) return ao - bo;
    if (ao === 0) return a.closesAt.getTime() - b.closesAt.getTime(); // 受付中は締切が近い順
    return STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.closesAt.getTime() - a.closesAt.getTime();
  });
}

/** 詳細。他人の投票は締切後のみ含める（締切前は自分の投票だけ） */
export async function getPredictionForUser(id: string, viewerId: string) {
  const p = await prisma.prediction.findUnique({
    where: { id },
    include: { options: { orderBy: { sortOrder: "asc" } }, _count: { select: { bets: true } } },
  });
  if (!p || p.status === "DRAFT") return null;
  const now = new Date();
  const publicBets = isBetsPublic(p, now);
  const bets = await prisma.bet.findMany({
    where: publicBets ? { predictionId: id } : { predictionId: id, userId: viewerId },
    include: { user: { select: { nickname: true } } },
    orderBy: { createdAt: "asc" },
  });
  return {
    prediction: p,
    myBet: bets.find((b) => b.userId === viewerId) ?? null,
    bets: publicBets ? bets : [],
    betsPublic: publicBets,
    bettingOpen: isBettingOpen(p, now),
  };
}
