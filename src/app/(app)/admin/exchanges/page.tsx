import { prisma } from "@/server/db";
import { processExchangeAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { formatJst } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminExchanges() {
  const [pending, done] = await Promise.all([
    prisma.exchangeRequest.findMany({
      where: { status: "PENDING" },
      include: { user: { select: { nickname: true } }, prize: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.exchangeRequest.findMany({
      where: { status: { not: "PENDING" } },
      include: { user: { select: { nickname: true } }, prize: true },
      orderBy: { processedAt: "desc" },
      take: 50,
    }),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="h1">交換申請</h1>
      {pending.length === 0 && <p className="card muted">未対応の申請はありません</p>}
      <ul className="space-y-2">
        {pending.map((r) => (
          <li key={r.id} className="card space-y-2">
            <p>
              <b>{r.user.nickname}</b> さん → <b>{r.prize.name}</b>（{r.cost}pt）
            </p>
            <p className="text-xs text-gray-500">{formatJst(r.createdAt)}</p>
            <div className="flex gap-2">
              <ActionForm action={processExchangeAction.bind(null, r.id, "DONE")}>
                <SubmitButton>対応済みにする</SubmitButton>
              </ActionForm>
              <ActionForm
                action={processExchangeAction.bind(null, r.id, "REJECTED")}
                confirm="却下してポイントを返却しますか?"
                className="flex flex-1 gap-2"
              >
                <input name="note" className="input py-2 text-sm" placeholder="却下理由（任意）" />
                <SubmitButton className="btn-danger">却下</SubmitButton>
              </ActionForm>
            </div>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <section>
          <h2 className="h2 mb-2">処理済み</h2>
          <ul className="card divide-y divide-gray-100 py-1 text-sm">
            {done.map((r) => (
              <li key={r.id} className="py-2">
                {r.user.nickname} / {r.prize.name} / {r.cost}pt —{" "}
                <b>{r.status === "DONE" ? "対応済み" : "却下"}</b>
                {r.note && `（${r.note}）`}
                <span className="ml-1 text-xs text-gray-400">{r.processedAt && formatJst(r.processedAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
