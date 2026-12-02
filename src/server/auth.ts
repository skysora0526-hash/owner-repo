import bcrypt from "bcryptjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma, transaction, isUniqueViolation } from "./db";
import { AppError } from "./errors";
import { grantPoints, PointSource } from "./points";
import { getSettings } from "./settings";

const BCRYPT_COST = 10;
export const SESSION_DAYS = 60;
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_COST);

export function validateNickname(raw: string): string {
  const n = raw.trim().normalize("NFKC");
  if (n.length < 1 || n.length > 20) throw new AppError("ニックネームは1〜20文字にしてください");
  if (/\s/.test(n)) throw new AppError("ニックネームに空白は使えません");
  return n;
}

export function validatePassword(raw: string): string {
  if (raw.length < 6) throw new AppError("パスワードは6文字以上にしてください");
  if (raw.length > 100) throw new AppError("パスワードが長すぎます");
  return raw;
}

export function hashPassword(pw: string) {
  return bcrypt.hash(pw, BCRYPT_COST);
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** 招待コード + ニックネーム + パスワードで登録。初期ポイントは ledger 経由で付与 */
export async function registerUser(input: { inviteCode: string; nickname: string; password: string }) {
  const settings = await getSettings();
  if (!safeEqual(input.inviteCode.trim(), settings.inviteCode)) throw new AppError("招待コードが違います");
  const nickname = validateNickname(input.nickname);
  const passwordHash = await hashPassword(validatePassword(input.password));
  try {
    return await transaction(async (tx) => {
      const user = await tx.user.create({ data: { nickname, passwordHash } });
      if (settings.initialPoints > 0) {
        await grantPoints(tx, {
          userId: user.id,
          amount: settings.initialPoints,
          source: PointSource.SIGNUP,
          reason: "新規登録ボーナス",
          idempotencyKey: `signup:${user.id}`,
        });
      }
      return user;
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError("そのニックネームは使われています");
    throw e;
  }
}

export async function authenticate(nickname: string, password: string) {
  const user = await prisma.user.findUnique({ where: { nickname: nickname.trim().normalize("NFKC") } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError("ニックネームまたはパスワードが違います");
  return user;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await prisma.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export async function getUserBySessionToken(token: string) {
  const s = await prisma.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { select: { id: true, nickname: true, role: true, balance: true } } },
  });
  if (!s) return null;
  if (s.expiresAt < new Date()) {
    await prisma.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  return s.user;
}

export async function deleteSession(token: string) {
  await prisma.session.deleteMany({ where: { id: hashToken(token) } });
}

/** 管理者によるパスワード再設定。既存のログインはすべて無効化 */
export async function adminResetPassword(userId: string, newPassword: string) {
  const passwordHash = await hashPassword(validatePassword(newPassword));
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);
}

export async function changeOwnPassword(userId: string, current: string, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(current, user.passwordHash))) throw new AppError("現在のパスワードが違います");
  const passwordHash = await hashPassword(validatePassword(next));
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
}
