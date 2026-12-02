# CLAUDE.md — みんなで予想

友達数人で遊ぶ、ポイント制の予想アプリ（PWA）。ポイントを賭けて予想に投票し、当たると配当がもらえる。ミニゲームでもポイントを稼げる。

## 技術スタック
- Next.js 15（App Router、Server Actions）+ TypeScript + Tailwind CSS v4
- Prisma 6 + PostgreSQL（本番は Neon か Supabase の無料枠、ホスティングは Vercel Hobby）
- 自前の認証: bcryptjs でパスワードをハッシュ化し、DB セッションを httpOnly Cookie で管理（Cookie にはトークン、DB にはその SHA-256 だけを保存）
- テスト: Vitest。テスト用の実 Postgres（`yosou_test`）に対して実行

## コマンド
| 用途 | コマンド |
|---|---|
| 開発サーバー | `npm run dev` |
| マイグレーション作成・適用（開発） | `npm run db:migrate` |
| シード投入 | `npm run db:seed`（admin/admin1234, taro/test1234, hanako/test1234） |
| テスト | `npm test`（`.env.test` のDBに migrate deploy してから vitest） |
| 型チェック | `npm run lint` |
| 本番ビルド | `npm run build`（Vercel では `vercel-build` が migrate deploy も実行） |
| 管理者作成（本番） | `npm run create-admin -- <ニックネーム> <パスワード>` |

## ディレクトリ
- `src/server/` — サーバー専用のビジネスロジック。Next.js に依存しないのでテストから直接呼べる
  - `points.ts` — **grantPoints（ポイント増減の唯一の入口）**、PointSource
  - `payout.ts` — **配当方式（固定オッズ）**。方式を変えるときはこのファイルだけ差し替える
  - `predictions.ts` — 予想の作成・編集・公開・投票・確定・中止、表示用クエリ
  - `bonus.ts` — 毎日ログインボーナス（JST基準）
  - `shop.ts` — 景品と交換申請
  - `games.ts` — ミニゲーム共通処理（開始、終了、検証、報酬、上限）
  - `settings.ts` — 設定値（DB の Setting テーブル。未保存の項目はコード内の既定値）
  - `auth.ts` / `session.ts` — 認証とセッション（`session.ts` は next/headers を使う）
- `src/app/actions/` — Server Actions（薄いラッパー。**必ず requireUser / requireAdmin で権限を確認**）
- `src/app/(auth)` — ログインと登録。`src/app/(app)` — ログイン必須の画面。`(app)/admin` — 管理画面
- `src/games/` — ミニゲーム
  - `registry.ts` — ゲーム定義の一覧（サーバーとクライアントで共通。React を含めない）
  - `clientRegistry.tsx` — ゲームIDと画面コンポーネントの対応
  - `GameHost.tsx` — プレイ開始・終了の通信と結果表示（全ゲーム共通）
  - `runner/` — ランゲーム「ネコダッシュ」（`physics.ts` の速度モデルはクライアントとサーバーで共通）
- `src/lib/` — クライアントとサーバーで共通の純粋関数（`odds.ts`、`time.ts`）
- `tests/` — Vitest

## 設計方針（必ず守る）
1. **ポイントの増減はすべて `grantPoints(tx, {...})` を通す。** User.balance を直接更新しない。PointLedger の合計は常に balance と一致させる（管理画面トップで整合性を確認できる）。
2. **クライアントの値は信用しない。** 賭け金、オッズ、配当、報酬はすべてサーバーで検証して確定する。オッズは DB の選択肢から取り、Bet.oddsBp に保存する。
3. **二重付与の防止**: 冪等にすべき付与には `idempotencyKey` を付ける（DB の一意制約で守られる）。
   - `payout:<betId>` / `refund:<betId>` / `bet:<betId>` / `signup:<userId>` / `login_bonus:<userId>:<JST日付>` / `minigame:<playId>` / `shop:<reqId>` / `shop_refund:<reqId>`
   - 状態が変わる処理（確定、中止、投票、交換処理、ゲーム終了）は対象の行を `SELECT ... FOR UPDATE` でロックしてから状態をチェックする。
4. オッズは ×100 の整数（`oddsBp`、2.50倍 = 250）で扱い、浮動小数は使わない。配当 = `floor(amount * oddsBp / 100)`。
5. 日付の区切りは JST（`src/lib/time.ts`）。
6. ユーザーに見せるエラーは `AppError`（日本語メッセージ）。それ以外の例外は汎用メッセージにする。

## 仕様の要点
- 登録には招待コード、ニックネーム、パスワード（6文字以上）が必要。初期ポイントは設定値（既定 3000）。
- 予想の状態: DRAFT（下書き。オッズ編集可）→ OPEN（公開。オッズ変更不可、締切までは投票可）→ RESOLVED / CANCELLED
  - 「締切」は status=OPEN かつ closesAt を過ぎた状態（専用のステータスは持たない）。
  - 投票は1人1予想につき1回（`@@unique([userId, predictionId])`）。変更・取消はできない。賭け金は1以上、所持ポイント以下の整数。
  - 他人の投票は締切後（または確定・中止の後）にのみ公開する。判定は `isBetsPublic()`。
  - 中止したら全員に賭け金を返却する。
- ログインボーナス: 1日1回、金額は設定値（既定 100）。
- 景品交換: 申請した時点でポイントを引き、在庫を1減らす。却下すると両方を戻す。
- ミニゲーム: サーバーで開始時刻を記録し、終了時に `verify()` でプレイ時間に対して距離が不自然でないか検証。報酬には1回あたり・1日あたり（ゲームごと、JST）の上限がある。

## ミニゲームの追加方法
1. `src/games/<id>/definition.ts` に `GameDefinition` を実装する（parseResult / score / verify / calcReward / settingsFields / defaultLimits）
2. `src/games/registry.ts` の `GAMES` に追加する
3. 画面コンポーネント（`GameComponentProps` を受け取る）を作り、`src/games/clientRegistry.tsx` に登録する
→ ポイント付与、上限チェック、ハイスコア、一覧表示、管理画面の設定欄は自動で使い回される。

## 新しいポイント獲得手段を足すとき
`PointSource` と `POINT_SOURCE_LABEL`（`src/server/points.ts`）に追加し、処理の中で `transaction(tx => grantPoints(tx, {...}))` を呼ぶ。source は DB 上では文字列なので、マイグレーションは不要。

## 注意
- `prisma migrate reset` は AI エージェントからの実行がブロックされる（全データ消去のため）。テストは `tests/helpers.ts` の `resetDb()`（TRUNCATE）でテスト用DBだけを初期化する。
- 本番ではシード（`db:seed`）を実行しない。管理者は `create-admin` で作る。
