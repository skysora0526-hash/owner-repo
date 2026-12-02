import { prisma, transaction } from "./db";
import { DuplicateGrantError } from "./errors";
import { grantPoints, PointSource } from "./points";
import { getSettings } from "./settings";
import { jstDateKey } from "@/lib/time";

const bonusKey = (userId: string, date: Date) => `login_bonus:${userId}:${jstDateKey(date)}`;

export async function hasClaimedLoginBonus(userId: string, now = new Date()) {
  const row = await prisma.pointLedger.findUnique({ where: { idempotencyKey: bonusKey(userId, now) } });
  return row !== null;
}

/**
 * 毎日ログインボーナス。1日1回（JST基準）。
 * 1日1回の保証は idempotencyKey=login_bonus:<userId>:<JST日付> の一意制約で行う（同時押しでも1回だけ）。
 */
export async function claimLoginBonus(
  userId: string,
  now = new Date(),
): Promise<{ claimed: true; amount: number; balance: number } | { claimed: false }> {
  const { loginBonus } = await getSettings();
  if (loginBonus <= 0) return { claimed: false };
  try {
    const r = await transaction((tx) =>
      grantPoints(tx, {
        userId,
        amount: loginBonus,
        source: PointSource.LOGIN_BONUS,
        reason: `ログインボーナス (${jstDateKey(now)})`,
        idempotencyKey: bonusKey(userId, now),
      }),
    );
    return { claimed: true, amount: loginBonus, balance: r.balance };
  } catch (e) {
    if (e instanceof DuplicateGrantError) return { claimed: false };
    throw e;
  }
}
