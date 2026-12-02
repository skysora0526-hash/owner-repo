import Link from "next/link";
import { prisma } from "@/server/db";
import { checkLedgerIntegrity } from "@/server/admin";

export const dynamic = "force-dynamic";

export default async function AdminTop() {
  const [pendingEx, open, waiting, users, totals, broken] = await Promise.all([
    prisma.exchangeRequest.count({ where: { status: "PENDING" } }),
    prisma.prediction.count({ where: { status: "OPEN", closesAt: { gt: new Date() } } }),
    prisma.prediction.count({ where: { status: "OPEN", closesAt: { lte: new Date() } } }),
    prisma.user.count(),
    prisma.user.aggregate({ _sum: { balance: true } }),
    checkLedgerIntegrity(),
  ]);
  const cards = [
    { href: "/admin/predictions", label: "結果確定待ち", value: waiting, alert: waiting > 0 },
    { href: "/admin/exchanges", label: "未対応の交換申請", value: pendingEx, alert: pendingEx > 0 },
    { href: "/admin/predictions", label: "受付中の予想", value: open },
    { href: "/admin/users", label: "ユーザー数", value: users },
  ];
  return (
    <div className="space-y-4">
      <h1 className="h1">管理画面</h1>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className={`card ${c.alert ? "ring-2 ring-red-400" : ""}`}>
            <p className="muted">{c.label}</p>
            <p className="text-3xl font-black">{c.value}</p>
          </Link>
        ))}
      </div>
      <div className="card">
        <p className="muted">全ユーザーの所持ポイント合計（流通量）</p>
        <p className="text-2xl font-black">{(totals._sum.balance ?? 0).toLocaleString()}pt</p>
        <p className="mt-1 text-xs text-gray-500">
          固定オッズでは配当総額が賭け金を上回りやすく、流通量は増えがちです。景品の価格や手動減算で調整してください。
        </p>
      </div>
      <div className={`card text-sm ${broken.length ? "bg-red-50" : ""}`}>
        {broken.length === 0 ? (
          <p>✅ 全ユーザーの残高とポイント履歴の合計は一致しています</p>
        ) : (
          <p className="font-bold text-red-700">
            ⚠ 残高と履歴が一致しないユーザー: {broken.map((b) => `${b.nickname}(残高${b.balance}/履歴${b.total})`).join(", ")}
          </p>
        )}
      </div>
      <Link href="/admin/predictions/new" className="btn-primary w-full">＋ 新しい予想を作る</Link>
    </div>
  );
}
