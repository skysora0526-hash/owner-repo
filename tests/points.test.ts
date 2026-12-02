import { beforeEach, describe, expect, it } from "vitest";
import { prisma, transaction } from "@/server/db";
import { grantPoints, PointSource } from "@/server/points";
import { DuplicateGrantError, InsufficientPointsError } from "@/server/errors";
import { adminAdjustPoints } from "@/server/admin";
import { processExchange, requestExchange } from "@/server/shop";
import { balanceOf, createUser, ledgerSum, resetDb } from "./helpers";

beforeEach(resetDb);

const grant = (userId: string, amount: number, key?: string) =>
  transaction((tx) => grantPoints(tx, { userId, amount, source: PointSource.ADMIN, reason: "t", idempotencyKey: key }));

describe("grantPoints", () => {
  it("残高と ledger を同時に更新する", async () => {
    const u = await createUser(0);
    await grant(u.id, 500);
    await grant(u.id, -200);
    expect(await balanceOf(u.id)).toBe(300);
    expect(await ledgerSum(u.id)).toBe(300);
    const last = await prisma.pointLedger.findFirst({ where: { userId: u.id }, orderBy: { createdAt: "desc" } });
    expect(last!.balanceAfter).toBe(300);
  });

  it("残高不足の減算はエラーで、何も変わらない", async () => {
    const u = await createUser(100);
    await expect(grant(u.id, -101)).rejects.toBeInstanceOf(InsufficientPointsError);
    expect(await balanceOf(u.id)).toBe(100);
    expect(await prisma.pointLedger.count({ where: { userId: u.id } })).toBe(1);
  });

  it("同じ idempotencyKey では二重付与されない", async () => {
    const u = await createUser(0);
    await grant(u.id, 100, "k1");
    await expect(grant(u.id, 100, "k1")).rejects.toBeInstanceOf(DuplicateGrantError);
    expect(await balanceOf(u.id)).toBe(100);
  });

  it("同じキーで同時に付与しても1回だけ", async () => {
    const u = await createUser(0);
    const rs = await Promise.allSettled(Array.from({ length: 5 }, () => grant(u.id, 100, "same")));
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await balanceOf(u.id)).toBe(100);
    expect(await ledgerSum(u.id)).toBe(100);
  });

  it("同時に減算しても残高はマイナスにならない", async () => {
    const u = await createUser(250);
    const rs = await Promise.allSettled(Array.from({ length: 5 }, () => grant(u.id, -100)));
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await balanceOf(u.id)).toBe(50);
    expect(await ledgerSum(u.id)).toBe(50);
  });

  it("0 や小数は不可", async () => {
    const u = await createUser(0);
    await expect(grant(u.id, 0)).rejects.toThrow();
    await expect(grant(u.id, 1.5)).rejects.toThrow();
  });
});

describe("管理者の手動調整", () => {
  it("理由必須、付与・減算できる", async () => {
    const admin = await createUser(0, "ADMIN");
    const u = await createUser(100);
    await expect(adminAdjustPoints(admin.id, u.id, "50", " ")).rejects.toThrow(/理由/);
    await adminAdjustPoints(admin.id, u.id, "+50", "救済");
    await adminAdjustPoints(admin.id, u.id, "-30", "調整");
    expect(await balanceOf(u.id)).toBe(120);
    await expect(adminAdjustPoints(admin.id, u.id, "-500", "調整")).rejects.toBeInstanceOf(InsufficientPointsError);
  });
});

describe("景品交換", () => {
  it("申請でポイントと在庫が減り、却下で両方戻る。二重処理は不可", async () => {
    const u = await createUser(1000);
    const prize = await prisma.prize.create({ data: { name: "ジュース", cost: 300, stock: 1 } });
    const req = await requestExchange(u.id, prize.id);
    expect(await balanceOf(u.id)).toBe(700);
    await expect(requestExchange(u.id, prize.id)).rejects.toThrow(/在庫切れ/);
    await processExchange(req.id, "REJECTED", "在庫なし");
    expect(await balanceOf(u.id)).toBe(1000);
    expect((await prisma.prize.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(1);
    await expect(processExchange(req.id, "REJECTED")).rejects.toThrow(/処理済み/);
    expect(await balanceOf(u.id)).toBe(1000);
    expect(await ledgerSum(u.id)).toBe(1000);
  });

  it("ポイント不足なら申請できず、在庫も減らない", async () => {
    const u = await createUser(100);
    const prize = await prisma.prize.create({ data: { name: "x", cost: 300, stock: 5 } });
    await expect(requestExchange(u.id, prize.id)).rejects.toBeInstanceOf(InsufficientPointsError);
    expect((await prisma.prize.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(5);
    expect(await prisma.exchangeRequest.count()).toBe(0);
  });
});
