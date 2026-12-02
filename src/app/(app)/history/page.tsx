import Link from "next/link";
import { prisma } from "@/server/db";
import { requireUser } from "@/server/session";
import { POINT_SOURCE_LABEL } from "@/server/points";
import { formatJst } from "@/lib/time";
import { formatOdds } from "@/lib/odds";
import { Signed } from "@/components/Points";

export const dynamic = "force-dynamic";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const tab = (await searchParams).tab === "points" ? "points" : "bets";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl bg-gray-200 p-1 text-center text-sm font-bold">
        <Link href="/history?tab=bets" className={`rounded-lg py-2 ${tab === "bets" ? "bg-white shadow" : "text-gray-600"}`}>
          投票履歴
        </Link>
        <Link href="/history?tab=points" className={`rounded-lg py-2 ${tab === "points" ? "bg-white shadow" : "text-gray-600"}`}>
          ポイント履歴
        </Link>
      </div>
      {tab === "bets" ? <Bets userId={user.id} /> : <Ledger userId={user.id} />}
    </div>
  );
}

async function Bets({ userId }: { userId: string }) {
  const bets = await prisma.bet.findMany({
    where: { userId },
    include: { prediction: true, option: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  if (bets.length === 0) return <p className="card muted">まだ投票していません</p>;
  return (
    <ul className="space-y-2">
      {bets.map((b) => (
        <li key={b.id}>
          <Link href={`/predictions/${b.predictionId}`} className="card block py-3">
            <p className="font-bold">{b.prediction.title}</p>
            <p className="text-sm text-gray-600">
              {b.option.label} に {b.amount.toLocaleString()}pt（×{formatOdds(b.oddsBp)}）
            </p>
            <p className="mt-1 text-sm">
              {b.status === "PENDING" && <span className="badge bg-amber-100 text-amber-800">結果待ち</span>}
              {b.status === "WON" && <span className="badge bg-green-100 text-green-700">的中 +{b.payout}pt</span>}
              {b.status === "LOST" && <span className="badge bg-gray-200 text-gray-600">はずれ</span>}
              {b.status === "REFUNDED" && <span className="badge bg-gray-200 text-gray-600">中止・返却</span>}
              <span className="ml-2 text-xs text-gray-400">{formatJst(b.createdAt)}</span>
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function Ledger({ userId }: { userId: string }) {
  const rows = await prisma.pointLedger.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 300 });
  if (rows.length === 0) return <p className="card muted">履歴はありません</p>;
  return (
    <ul className="card divide-y divide-gray-100 py-1">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{r.reason}</p>
            <p className="text-xs text-gray-500">
              {POINT_SOURCE_LABEL[r.source] ?? r.source}・{formatJst(r.createdAt)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <Signed value={r.amount} />
            <p className="text-xs text-gray-400 tabular-nums">残高 {r.balanceAfter.toLocaleString()}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
