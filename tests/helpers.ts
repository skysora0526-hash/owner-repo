import { prisma, transaction } from "@/server/db";
import { grantPoints, PointSource } from "@/server/points";

if (!process.env.DATABASE_URL?.includes("test")) {
  throw new Error("テストは .env.test のテスト用DBで実行してください（npm test）");
}

export async function resetDb() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "PointLedger","Bet","PredictionOption","Prediction","ExchangeRequest","Prize","GamePlay","Session","Setting","User" CASCADE`,
  );
}

let n = 0;
export async function createUser(balance = 1000, role: "USER" | "ADMIN" = "USER") {
  const user = await prisma.user.create({ data: { nickname: `user${++n}`, passwordHash: "x", role } });
  if (balance > 0) {
    await transaction((tx) =>
      grantPoints(tx, { userId: user.id, amount: balance, source: PointSource.SIGNUP, reason: "test" }),
    );
  }
  return user;
}

export async function balanceOf(userId: string) {
  return (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).balance;
}

/** 残高キャッシュと ledger 合計が一致することを確認 */
export async function ledgerSum(userId: string) {
  const r = await prisma.pointLedger.aggregate({ where: { userId }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}

export async function createOpenPrediction(odds: string[] = ["2.5", "1.5"], closesInMs = 3600_000) {
  return prisma.prediction.create({
    data: {
      title: "テスト予想",
      status: "OPEN",
      closesAt: new Date(Date.now() + closesInMs),
      options: { create: odds.map((o, i) => ({ label: `選択肢${i + 1}`, oddsBp: Math.round(Number(o) * 100), sortOrder: i })) },
    },
    include: { options: { orderBy: { sortOrder: "asc" } } },
  });
}
