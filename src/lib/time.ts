/** 日本時間(JST, UTC+9 固定・夏時間なし)のユーティリティ。クライアント/サーバー共通 */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** JST での日付キー "YYYY-MM-DD" */
export function jstDateKey(date: Date = new Date()): string {
  return new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

/** その日(JST)の 0:00 を表す Date */
export function jstStartOfDay(date: Date = new Date()): Date {
  const key = jstDateKey(date);
  return new Date(`${key}T00:00:00+09:00`);
}

/** <input type="datetime-local"> の値(JSTとして解釈)を Date に */
export function parseJstLocalInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+09:00`);
  return isNaN(d.getTime()) ? null : d;
}

/** Date を datetime-local 用の JST 文字列に */
export function toJstLocalInput(date: Date): string {
  return new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 16);
}

export function formatJst(date: Date | string): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}
