import type { Prisma } from "@prisma/client";
import { isUniqueViolation, type Tx } from "./db";
import { AppError, DuplicateGrantError, InsufficientPointsError } from "./errors";

/**
 * ポイント増減の種類。新しい獲得手段を足すときはここに追加する。
 * （DB上は文字列なのでマイグレーション不要）
 */
export const PointSource = {
  SIGNUP: "SIGNUP",
  BET: "BET",
  PAYOUT: "PAYOUT",
  REFUND: "REFUND",
  SHOP: "SHOP",
  SHOP_REFUND: "SHOP_REFUND",
  MINIGAME: "MINIGAME",
  LOGIN_BONUS: "LOGIN_BONUS",
  ADMIN: "ADMIN",
} as const;
export type PointSource = (typeof PointSource)[keyof typeof PointSource];

export const POINT_SOURCE_LABEL: Record<string, string> = {
  SIGNUP: "登録ボーナス",
  BET: "投票",
  PAYOUT: "配当",
  REFUND: "返却",
  SHOP: "景品交換",
  SHOP_REFUND: "交換却下で返却",
  MINIGAME: "ミニゲーム",
  LOGIN_BONUS: "ログインボーナス",
  ADMIN: "管理者調整",
};

export interface GrantParams {
  userId: string;
  /** 正なら付与、負なら減算。0 は不可 */
  amount: number;
  source: PointSource;
  /** 履歴に表示する理由 */
  reason: string;
  meta?: Prisma.InputJsonValue;
  /** 同じキーでは二度と付与されない（DBの一意制約で保証） */
  idempotencyKey?: string;
  /** true なら残高をマイナスにする減算も許可（管理者調整用）。既定 false */
  allowNegative?: boolean;
}

/**
 * ポイント増減の唯一の入口。必ずトランザクション(tx)内で呼ぶ。
 * - User.balance の更新と PointLedger への記録を同じトランザクションで行う
 * - 減算は「残高 >= 減算額」を UPDATE の条件にして原子的にチェック（同時実行でもマイナスにならない）
 * - idempotencyKey が重複したら DuplicateGrantError（トランザクションごとロールバックされる）
 */
export async function grantPoints(tx: Tx, p: GrantParams): Promise<{ balance: number; ledgerId: string }> {
  if (!Number.isSafeInteger(p.amount) || p.amount === 0) {
    throw new AppError("ポイント数が不正です");
  }
  const rows = p.allowNegative
    ? await tx.$queryRaw<{ balance: number }[]>`
        UPDATE "User" SET balance = balance + ${p.amount}
        WHERE id = ${p.userId} RETURNING balance`
    : await tx.$queryRaw<{ balance: number }[]>`
        UPDATE "User" SET balance = balance + ${p.amount}
        WHERE id = ${p.userId} AND balance + ${p.amount} >= 0 RETURNING balance`;

  if (rows.length === 0) {
    const exists = await tx.user.findUnique({ where: { id: p.userId }, select: { id: true } });
    if (!exists) throw new AppError("ユーザーが見つかりません");
    throw new InsufficientPointsError();
  }
  const balance = Number(rows[0].balance);

  try {
    const ledger = await tx.pointLedger.create({
      data: {
        userId: p.userId,
        amount: p.amount,
        balanceAfter: balance,
        source: p.source,
        reason: p.reason,
        meta: p.meta,
        idempotencyKey: p.idempotencyKey,
      },
      select: { id: true },
    });
    return { balance, ledgerId: ledger.id };
  } catch (e) {
    if (isUniqueViolation(e)) throw new DuplicateGrantError(p.idempotencyKey ?? "");
    throw e;
  }
}
