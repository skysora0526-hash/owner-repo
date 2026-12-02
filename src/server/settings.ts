import { prisma, type Tx } from "./db";
import { getGame } from "@/games/registry";
import { COMMON_LIMIT_FIELDS, type GameSettingField } from "@/games/types";

export interface AppSettings {
  initialPoints: number;
  loginBonus: number;
  inviteCode: string;
}

export const APP_SETTING_DEFAULTS = (): AppSettings => ({
  initialPoints: 3000,
  loginBonus: 100,
  inviteCode: process.env.INVITE_CODE ?? "friends",
});

type Db = Tx | typeof prisma;

/** DB に保存された値を既定値に上書きして返す（未保存の項目は既定値） */
export async function getSettings(db: Db = prisma): Promise<AppSettings> {
  const rows = await db.setting.findMany({ where: { key: { in: ["initialPoints", "loginBonus", "inviteCode"] } } });
  const s = APP_SETTING_DEFAULTS() as unknown as Record<string, unknown>;
  for (const r of rows) s[r.key] = r.value;
  return s as unknown as AppSettings;
}

export async function updateSettings(patch: Partial<AppSettings>, db: Db = prisma) {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}

export function gameSettingFields(gameId: string): GameSettingField[] {
  const g = getGame(gameId);
  if (!g) return [];
  return [...g.settingsFields, ...COMMON_LIMIT_FIELDS(g.defaultLimits)];
}

/** ゲームの報酬設定（固有項目 + maxPerPlay + maxPerDay） */
export async function getGameSettings(gameId: string, db: Db = prisma): Promise<Record<string, number>> {
  const fields = gameSettingFields(gameId);
  const row = await db.setting.findUnique({ where: { key: `game:${gameId}` } });
  const stored = (row?.value ?? {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const f of fields) {
    const v = stored[f.key];
    out[f.key] = typeof v === "number" && Number.isFinite(v) ? v : f.default;
  }
  return out;
}

export async function updateGameSettings(gameId: string, values: Record<string, number>, db: Db = prisma) {
  const key = `game:${gameId}`;
  await db.setting.upsert({ where: { key }, create: { key, value: values }, update: { value: values } });
}
