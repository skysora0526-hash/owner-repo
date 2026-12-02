import { prisma, transaction } from "./db";
import { AppError } from "./errors";
import { grantPoints, PointSource } from "./points";

export interface PrizeInput {
  name: string;
  description: string;
  cost: string;
  stock: string; // 空 = 無制限
}

export function validatePrizeInput(input: PrizeInput) {
  const name = input.name.trim();
  if (!name) throw new AppError("景品名を入力してください");
  if (!/^\d+$/.test(input.cost.trim()) || Number(input.cost) < 1) throw new AppError("必要ポイントは1以上の整数にしてください");
  const stockStr = input.stock.trim();
  if (stockStr && !/^\d+$/.test(stockStr)) throw new AppError("在庫は0以上の整数（空欄なら無制限）にしてください");
  return {
    name,
    description: input.description.trim(),
    cost: Number(input.cost),
    stock: stockStr ? Number(stockStr) : null,
  };
}

export const createPrize = (input: PrizeInput) => prisma.prize.create({ data: validatePrizeInput(input) });
export const updatePrize = (id: string, input: PrizeInput) =>
  prisma.prize.update({ where: { id }, data: validatePrizeInput(input) });
export const deletePrize = (id: string) => prisma.prize.update({ where: { id }, data: { deletedAt: new Date() } });

/** 交換申請: ポイントを先に引き、在庫を1減らす */
export async function requestExchange(userId: string, prizeId: string) {
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Prize" WHERE id = ${prizeId} FOR UPDATE`;
    const prize = await tx.prize.findUnique({ where: { id: prizeId } });
    if (!prize || prize.deletedAt) throw new AppError("景品が見つかりません");
    if (prize.stock !== null && prize.stock <= 0) throw new AppError("在庫切れです");
    if (prize.stock !== null) await tx.prize.update({ where: { id: prizeId }, data: { stock: { decrement: 1 } } });
    const req = await tx.exchangeRequest.create({ data: { userId, prizeId, cost: prize.cost } });
    await grantPoints(tx, {
      userId,
      amount: -prize.cost,
      source: PointSource.SHOP,
      reason: `景品交換「${prize.name}」`,
      meta: { prizeId, requestId: req.id },
      idempotencyKey: `shop:${req.id}`,
    });
    return req;
  });
}

/** 申請の処理: 対応済み / 却下（ポイント返却・在庫を戻す） */
export async function processExchange(requestId: string, action: "DONE" | "REJECTED", note?: string) {
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ExchangeRequest" WHERE id = ${requestId} FOR UPDATE`;
    const req = await tx.exchangeRequest.findUnique({ where: { id: requestId }, include: { prize: true } });
    if (!req) throw new AppError("申請が見つかりません");
    if (req.status !== "PENDING") throw new AppError("この申請は処理済みです");
    await tx.exchangeRequest.update({
      where: { id: requestId },
      data: { status: action, note: note?.trim() || null, processedAt: new Date() },
    });
    if (action === "REJECTED") {
      if (req.prize.stock !== null) await tx.prize.update({ where: { id: req.prizeId }, data: { stock: { increment: 1 } } });
      await grantPoints(tx, {
        userId: req.userId,
        amount: req.cost,
        source: PointSource.SHOP_REFUND,
        reason: `交換申請「${req.prize.name}」却下のため返却${note?.trim() ? `（${note.trim()}）` : ""}`,
        meta: { requestId },
        idempotencyKey: `shop_refund:${requestId}`,
      });
    }
  });
}
