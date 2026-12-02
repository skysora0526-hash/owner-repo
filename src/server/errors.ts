/** ユーザーにそのまま見せてよいエラー（日本語メッセージ） */
export class AppError extends Error {
  constructor(message: string, public code: string = "APP_ERROR") {
    super(message);
    this.name = "AppError";
  }
}

export class InsufficientPointsError extends AppError {
  constructor() {
    super("ポイントが足りません", "INSUFFICIENT_POINTS");
  }
}

/** 同じ idempotencyKey での二重付与を検出 */
export class DuplicateGrantError extends AppError {
  constructor(key: string) {
    super(`この付与は処理済みです (${key})`, "DUPLICATE_GRANT");
  }
}
