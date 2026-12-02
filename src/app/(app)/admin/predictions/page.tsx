import Link from "next/link";
import { prisma } from "@/server/db";
import { formatJst } from "@/lib/time";
import { PredictionBadge } from "@/components/PredictionBadge";

export const dynamic = "force-dynamic";

export default async function AdminPredictions() {
  const list = await prisma.prediction.findMany({
    include: { _count: { select: { bets: true } } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="h1">予想の管理</h1>
        <Link href="/admin/predictions/new" className="btn-primary btn-sm">＋ 新規作成</Link>
      </div>
      <ul className="space-y-2">
        {list.map((p) => (
          <li key={p.id}>
            <Link href={`/admin/predictions/${p.id}`} className="card block py-3">
              <div className="flex items-center justify-between">
                <PredictionBadge status={p.status} closesAt={p.closesAt} />
                <span className="text-xs text-gray-500">締切 {formatJst(p.closesAt)}</span>
              </div>
              <p className="mt-1 font-bold">{p.title}</p>
              <p className="text-xs text-gray-500">投票 {p._count.bets}件</p>
            </Link>
          </li>
        ))}
        {list.length === 0 && <p className="card muted">まだ予想がありません</p>}
      </ul>
    </div>
  );
}
