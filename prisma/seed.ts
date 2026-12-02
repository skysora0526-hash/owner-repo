/**
 * 動作確認用シードデータ（ローカル開発専用。本番では使わないこと）
 *   管理者: admin / admin1234
 *   ユーザー: taro / test1234, hanako / test1234
 *   サンプル予想1件（受付中）、景品2件
 */
import { prisma, transaction } from "../src/server/db";
import { hashPassword } from "../src/server/auth";
import { grantPoints, PointSource } from "../src/server/points";
import { APP_SETTING_DEFAULTS } from "../src/server/settings";

async function upsertUser(nickname: string, password: string, role: "USER" | "ADMIN") {
  const existing = await prisma.user.findUnique({ where: { nickname } });
  if (existing) return existing;
  const passwordHash = await hashPassword(password);
  return transaction(async (tx) => {
    const user = await tx.user.create({ data: { nickname, passwordHash, role } });
    await grantPoints(tx, {
      userId: user.id,
      amount: APP_SETTING_DEFAULTS().initialPoints,
      source: PointSource.SIGNUP,
      reason: "新規登録ボーナス",
      idempotencyKey: `signup:${user.id}`,
    });
    return user;
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("本番環境ではシードを実行しないでください");
  await upsertUser("admin", "admin1234", "ADMIN");
  await upsertUser("taro", "test1234", "USER");
  await upsertUser("hanako", "test1234", "USER");

  if ((await prisma.prediction.count()) === 0) {
    await prisma.prediction.create({
      data: {
        title: "週末の天気、東京は晴れる?",
        description: "土曜日正午の東京の天気で判定します。",
        status: "OPEN",
        closesAt: new Date(Date.now() + 3 * 86400_000),
        options: {
          create: [
            { label: "晴れ", oddsBp: 180, sortOrder: 0 },
            { label: "くもり", oddsBp: 250, sortOrder: 1 },
            { label: "雨", oddsBp: 400, sortOrder: 2 },
          ],
        },
      },
    });
  }
  if ((await prisma.prize.count()) === 0) {
    await prisma.prize.createMany({
      data: [
        { name: "ジュース1本おごり", description: "次に会ったときに好きなジュースを1本", cost: 5000, stock: null },
        { name: "ランチおごり", description: "1000円まで", cost: 20000, stock: 3 },
      ],
    });
  }
  console.log("シード完了: admin/admin1234, taro/test1234, hanako/test1234");
}

main().finally(() => prisma.$disconnect());
