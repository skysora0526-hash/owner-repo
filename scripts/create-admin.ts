/**
 * 本番用: 管理者アカウントを作成（または既存ユーザーを管理者に昇格）する。
 *   DATABASE_URL=... npm run create-admin -- <ニックネーム> <パスワード>
 */
import { prisma, transaction } from "../src/server/db";
import { hashPassword, validateNickname, validatePassword } from "../src/server/auth";
import { grantPoints, PointSource } from "../src/server/points";
import { getSettings } from "../src/server/settings";

async function main() {
  const [nicknameRaw, password] = process.argv.slice(2);
  if (!nicknameRaw || !password) {
    console.error("使い方: npm run create-admin -- <ニックネーム> <パスワード>");
    process.exit(1);
  }
  const nickname = validateNickname(nicknameRaw);
  const existing = await prisma.user.findUnique({ where: { nickname } });
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { role: "ADMIN" } });
    console.log(`既存ユーザー「${nickname}」を管理者にしました`);
    return;
  }
  const passwordHash = await hashPassword(validatePassword(password));
  const { initialPoints } = await getSettings();
  await transaction(async (tx) => {
    const user = await tx.user.create({ data: { nickname, passwordHash, role: "ADMIN" } });
    if (initialPoints > 0)
      await grantPoints(tx, { userId: user.id, amount: initialPoints, source: PointSource.SIGNUP, reason: "新規登録ボーナス", idempotencyKey: `signup:${user.id}` });
  });
  console.log(`管理者「${nickname}」を作成しました`);
}

main().finally(() => prisma.$disconnect());
