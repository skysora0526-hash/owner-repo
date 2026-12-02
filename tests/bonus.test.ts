import { beforeEach, describe, expect, it } from "vitest";
import { claimLoginBonus, hasClaimedLoginBonus } from "@/server/bonus";
import { updateSettings } from "@/server/settings";
import { jstDateKey } from "@/lib/time";
import { balanceOf, createUser, ledgerSum, resetDb } from "./helpers";

beforeEach(resetDb);

describe("JST の日付", () => {
  it("UTC 15:00 で日付が変わる", () => {
    expect(jstDateKey(new Date("2026-12-01T14:59:59Z"))).toBe("2026-12-01");
    expect(jstDateKey(new Date("2026-12-01T15:00:00Z"))).toBe("2026-12-02");
  });
});

describe("ログインボーナス", () => {
  it("1日1回だけもらえる", async () => {
    const u = await createUser(0);
    const now = new Date("2026-12-02T03:00:00Z"); // JST 12:00
    expect(await claimLoginBonus(u.id, now)).toEqual({ claimed: true, amount: 100, balance: 100 });
    expect(await claimLoginBonus(u.id, now)).toEqual({ claimed: false });
    // 同じ JST 日付の 23:59
    expect(await claimLoginBonus(u.id, new Date("2026-12-02T14:59:00Z"))).toEqual({ claimed: false });
    expect(await hasClaimedLoginBonus(u.id, now)).toBe(true);
    expect(await balanceOf(u.id)).toBe(100);
  });

  it("JST の日付が変わればまたもらえる（UTCではまだ同じ日でも）", async () => {
    const u = await createUser(0);
    await claimLoginBonus(u.id, new Date("2026-12-02T14:00:00Z")); // JST 12/2 23:00
    const r = await claimLoginBonus(u.id, new Date("2026-12-02T15:00:00Z")); // JST 12/3 0:00
    expect(r.claimed).toBe(true);
    expect(await balanceOf(u.id)).toBe(200);
  });

  it("同時に押しても1回だけ", async () => {
    const u = await createUser(0);
    const now = new Date();
    const rs = await Promise.all(Array.from({ length: 5 }, () => claimLoginBonus(u.id, now)));
    expect(rs.filter((r) => r.claimed)).toHaveLength(1);
    expect(await balanceOf(u.id)).toBe(100);
    expect(await ledgerSum(u.id)).toBe(100);
  });

  it("金額は設定値に従う", async () => {
    await updateSettings({ loginBonus: 250 });
    const u = await createUser(0);
    expect(await claimLoginBonus(u.id)).toMatchObject({ claimed: true, amount: 250 });
  });

  it("残高0の人もボーナスで復活できる", async () => {
    const u = await createUser(0);
    expect(await balanceOf(u.id)).toBe(0);
    await claimLoginBonus(u.id);
    expect(await balanceOf(u.id)).toBe(100);
  });
});
