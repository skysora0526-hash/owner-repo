import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/server/session";
import { getPredictionForUser } from "@/server/predictions";
import { formatJst } from "@/lib/time";
import { formatOdds } from "@/lib/odds";
import { PredictionBadge } from "@/components/PredictionBadge";
import { BetForm } from "./BetForm";

export const dynamic = "force-dynamic";

const BET_STATUS: Record<string, string> = { PENDING: "結果待ち", WON: "的中", LOST: "はずれ", REFUNDED: "返却" };

export default async function PredictionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const data = await getPredictionForUser(id, user.id);
  if (!data) notFound();
  const { prediction: p, myBet, bets, betsPublic, bettingOpen } = data;
  const myOption = myBet && p.options.find((o) => o.id === myBet.optionId);

  return (
    <div className="space-y-4">
      <Link href="/" className="muted">← 一覧へ</Link>
      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <PredictionBadge status={p.status} closesAt={p.closesAt} />
          <span className="text-xs text-gray-500">締切 {formatJst(p.closesAt)}</span>
        </div>
        <h1 className="h1">{p.title}</h1>
        {p.description && <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{p.description}</p>}
        <ul className="mt-3 space-y-1.5">
          {p.options.map((o) => (
            <li
              key={o.id}
              className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                p.resolvedOptionId === o.id ? "bg-purple-600 text-white" : "bg-gray-50"
              }`}
            >
              <span className="font-bold">
                {p.resolvedOptionId === o.id && "🏆 "}
                {o.label}
              </span>
              <span className="font-black">×{formatOdds(o.oddsBp)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-gray-500">
          オッズは賭け金込みの倍率です（例: ×2.50 で 100pt 賭けて当たると 250pt 戻る）。{p._count.bets}人が投票済み
        </p>
      </div>

      {myBet ? (
        <div className="card border-l-4 border-brand-600">
          <p className="muted">あなたの投票</p>
          <p className="text-lg font-black">
            {myOption?.label} に {myBet.amount.toLocaleString()}pt（×{formatOdds(myBet.oddsBp)}）
          </p>
          <p className="text-sm">
            {myBet.status === "PENDING" && `当たれば ${Math.floor((myBet.amount * myBet.oddsBp) / 100).toLocaleString()}pt`}
            {myBet.status === "WON" && <b className="text-green-700">🎉 的中! +{myBet.payout?.toLocaleString()}pt</b>}
            {myBet.status === "LOST" && <span className="text-gray-500">はずれ…</span>}
            {myBet.status === "REFUNDED" && <span className="text-gray-500">中止のため返却されました</span>}
          </p>
        </div>
      ) : bettingOpen ? (
        <BetForm
          predictionId={p.id}
          options={p.options.map((o) => ({ id: o.id, label: o.label, oddsBp: o.oddsBp }))}
          balance={user.balance}
        />
      ) : (
        <p className="card muted">この予想は締め切られました（あなたは投票していません）</p>
      )}

      <section className="card">
        <h2 className="h2 mb-2">みんなの投票</h2>
        {!betsPublic ? (
          <p className="muted">🔒 締切後に全員の投票内容が公開されます</p>
        ) : bets.length === 0 ? (
          <p className="muted">投票はありませんでした</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {bets.map((b) => {
              const o = p.options.find((x) => x.id === b.optionId);
              return (
                <li key={b.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <b>{b.user.nickname}</b>
                    <span className="text-gray-500"> → {o?.label}</span>
                  </span>
                  <span className="text-right">
                    <b className="tabular-nums">{b.amount.toLocaleString()}pt</b>
                    <span className="ml-1 text-xs text-gray-500">
                      {BET_STATUS[b.status]}
                      {b.status === "WON" && ` +${b.payout}`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
