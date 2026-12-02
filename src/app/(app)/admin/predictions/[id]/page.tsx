import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/server/db";
import {
  cancelPredictionAction,
  deletePredictionAction,
  publishPredictionAction,
  resolvePredictionAction,
  updatePredictionAction,
} from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { PredictionBadge } from "@/components/PredictionBadge";
import { formatOdds, payoutFor } from "@/lib/odds";
import { formatJst, toJstLocalInput } from "@/lib/time";
import { PredictionForm } from "../PredictionForm";

export const dynamic = "force-dynamic";

export default async function AdminPredictionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await prisma.prediction.findUnique({
    where: { id },
    include: {
      options: { orderBy: { sortOrder: "asc" } },
      bets: { include: { user: { select: { nickname: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!p) notFound();

  const stats = p.options.map((o) => {
    const bets = p.bets.filter((b) => b.optionId === o.id);
    return {
      ...o,
      count: bets.length,
      amount: bets.reduce((s, b) => s + b.amount, 0),
      liability: bets.reduce((s, b) => s + payoutFor(b.amount, b.oddsBp), 0),
    };
  });
  const totalStake = stats.reduce((s, o) => s + o.amount, 0);
  const editable = p.status === "DRAFT" || p.status === "OPEN";

  return (
    <div className="space-y-4">
      <Link href="/admin/predictions" className="muted">← 予想一覧</Link>
      <div className="flex items-center gap-2">
        <PredictionBadge status={p.status} closesAt={p.closesAt} />
        <h1 className="h1">{p.title}</h1>
      </div>

      <section className="card">
        <h2 className="h2 mb-2">投票状況（賭け金合計 {totalStake.toLocaleString()}pt）</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              <th className="py-1">選択肢</th>
              <th>オッズ</th>
              <th className="text-right">人数</th>
              <th className="text-right">賭け金</th>
              <th className="text-right">当たり時の配当</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((o) => (
              <tr key={o.id} className={`border-t ${p.resolvedOptionId === o.id ? "bg-purple-50 font-bold" : ""}`}>
                <td className="py-1.5">{p.resolvedOptionId === o.id && "🏆"}{o.label}</td>
                <td>×{formatOdds(o.oddsBp)}</td>
                <td className="text-right">{o.count}</td>
                <td className="text-right tabular-nums">{o.amount.toLocaleString()}</td>
                <td className="text-right tabular-nums">{o.liability.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {p.bets.length > 0 && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-gray-600">投票の内訳</summary>
            <ul className="mt-1">
              {p.bets.map((b) => (
                <li key={b.id}>
                  {b.user.nickname}: {p.options.find((o) => o.id === b.optionId)?.label} {b.amount}pt (×{formatOdds(b.oddsBp)}) {b.status}
                  {b.payout != null && ` → ${b.payout}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {p.status === "RESOLVED" && (
        <div className="card bg-purple-50 text-sm">
          <p className="font-bold">
            ✅ 結果確定済み: 正解「{p.options.find((o) => o.id === p.resolvedOptionId)?.label}」
          </p>
          <p>
            的中 {p.bets.filter((b) => b.status === "WON").length}件 / 配当合計{" "}
            {p.bets.reduce((s, b) => s + (b.status === "WON" ? b.payout ?? 0 : 0), 0).toLocaleString()}pt
            {p.resolvedAt && `（${formatJst(p.resolvedAt)}）`}
          </p>
        </div>
      )}
      {p.status === "CANCELLED" && (
        <div className="card bg-gray-100 text-sm font-bold">
          🚫 中止済み（{p.bets.length}件の賭け金を返却）{p.resolvedAt && ` ${formatJst(p.resolvedAt)}`}
        </div>
      )}

      {p.status === "DRAFT" && (
        <ActionForm
          action={publishPredictionAction.bind(null, p.id)}
          confirm="公開すると投票受付が始まり、オッズは変更できなくなります。公開しますか?"
          className="card"
        >
          <p className="mb-2 text-sm">下書きです。ユーザーにはまだ表示されていません。</p>
          <SubmitButton>公開して投票受付を開始</SubmitButton>
        </ActionForm>
      )}

      {p.status === "OPEN" && (
        <ActionForm
          action={resolvePredictionAction.bind(null, p.id)}
          confirm="この選択肢を正解として確定し、配当を付与します。取り消せません。よろしいですか?"
          className="card space-y-2"
        >
          <h2 className="h2">結果を確定する</h2>
          {p.closesAt > new Date() && (
            <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
              まだ締切前です（{formatJst(p.closesAt)}）。確定すると投票受付も終了します。
            </p>
          )}
          <select name="optionId" className="input" defaultValue="">
            <option value="" disabled>正解の選択肢を選ぶ</option>
            {p.options.map((o) => (
              <option key={o.id} value={o.id}>{o.label}（×{formatOdds(o.oddsBp)}）</option>
            ))}
          </select>
          <SubmitButton>確定して配当を付与</SubmitButton>
        </ActionForm>
      )}

      {editable && (
        <section className="space-y-2">
          <h2 className="h2">編集</h2>
          <PredictionForm
            action={updatePredictionAction.bind(null, p.id)}
            optionsLocked={p.status !== "DRAFT"}
            initial={{
              title: p.title,
              description: p.description,
              closesAt: toJstLocalInput(p.closesAt),
              options: p.options.map((o) => ({ label: o.label, odds: formatOdds(o.oddsBp) })),
            }}
          />
        </section>
      )}

      {editable && (
        <div className="card space-y-2">
          <h2 className="h2 text-red-700">危険な操作</h2>
          <ActionForm
            action={cancelPredictionAction.bind(null, p.id)}
            confirm="予想を中止し、全員の賭け金を返却します。取り消せません。よろしいですか?"
          >
            <SubmitButton className="btn-danger">中止して全員に返却</SubmitButton>
          </ActionForm>
          {p.status === "RESOLVED" && (
        <div className="card bg-purple-50 text-sm">
          <p className="font-bold">
            ✅ 結果確定済み: 正解「{p.options.find((o) => o.id === p.resolvedOptionId)?.label}」
          </p>
          <p>
            的中 {p.bets.filter((b) => b.status === "WON").length}件 / 配当合計{" "}
            {p.bets.reduce((s, b) => s + (b.status === "WON" ? b.payout ?? 0 : 0), 0).toLocaleString()}pt
            {p.resolvedAt && `（${formatJst(p.resolvedAt)}）`}
          </p>
        </div>
      )}
      {p.status === "CANCELLED" && (
        <div className="card bg-gray-100 text-sm font-bold">
          🚫 中止済み（{p.bets.length}件の賭け金を返却）{p.resolvedAt && ` ${formatJst(p.resolvedAt)}`}
        </div>
      )}

      {p.status === "DRAFT" && (
            <ActionForm action={deletePredictionAction.bind(null, p.id)} confirm="下書きを削除しますか?">
              <SubmitButton className="btn-secondary">下書きを削除</SubmitButton>
            </ActionForm>
          )}
        </div>
      )}
    </div>
  );
}
