import { prisma, transaction } from "./db";
import { AppError } from "./errors";
import { grantPoints, PointSource } from "./points";

/** 管理者による手動付与・減算（理由必須）。減算で残高がマイナスになる場合はエラー */
export async function adminAdjustPoints(adminId: string, userId: string, rawAmount: string, reason: string) {
  const s = rawAmount.trim();
  if (!/^[+-]?\d+$/.test(s) || Number(s) === 0) throw new AppError("ポイントは0以外の整数で入力してください（減算はマイナス）");
  const r = reason.trim();
  if (!r) throw new AppError("理由を入力してください");
  return transaction((tx) =>
    grantPoints(tx, {
      userId,
      amount: Number(s),
      source: PointSource.ADMIN,
      reason: r,
      meta: { adminId },
    }),
  );
}

export async function listUsers() {
  return prisma.user.findMany({
    select: { id: true, nickname: true, role: true, balance: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
}

/** 残高キャッシュと ledger 合計が一致しているか（管理画面での確認用） */
export async function checkLedgerIntegrity() {
  const rows = await prisma.$queryRaw<{ id: string; nickname: string; balance: number; total: bigint | null }[]>`
    SELECT u.id, u.nickname, u.balance, COALESCE(SUM(l.amount), 0) AS total
    FROM "User" u LEFT JOIN "PointLedger" l ON l."userId" = u.id
    GROUP BY u.id`;
  return rows.filter((r) => Number(r.total) !== r.balance).map((r) => ({ ...r, total: Number(r.total) }));
}

export async function setRole(userId: string, role: "USER" | "ADMIN", actorId: string) {
  if (userId === actorId && role !== "ADMIN") throw new AppError("自分の管理者権限は外せません");
  await prisma.user.update({ where: { id: userId }, data: { role } });
}
