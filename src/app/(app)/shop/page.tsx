import { prisma } from "@/server/db";
import { requireUser } from "@/server/session";
import { exchangeAction } from "@/app/actions/user";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { Points } from "@/components/Points";
import { formatJst } from "@/lib/time";

export const dynamic = "force-dynamic";

const STATUS = { PENDING: "対応待ち", DONE: "対応済み", REJECTED: "却下（返却済み）" } as const;

export default async function ShopPage() {
  const user = await requireUser();
  const [prizes, requests] = await Promise.all([
    prisma.prize.findMany({ where: { deletedAt: null }, orderBy: { cost: "asc" } }),
    prisma.exchangeRequest.findMany({
      where: { userId: user.id },
      include: { prize: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-5">
      <section>
        <h1 className="h1 mb-2">景品ショップ</h1>
        {prizes.length === 0 ? (
          <p className="card muted">景品はまだありません</p>
        ) : (
          <ul className="space-y-3">
            {prizes.map((p) => {
              const soldOut = p.stock !== null && p.stock <= 0;
              const short = user.balance < p.cost;
              return (
                <li key={p.id} className="card">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">{p.name}</p>
                      {p.description && <p className="whitespace-pre-wrap text-sm text-gray-600">{p.description}</p>}
                      <p className="mt-1 text-xs text-gray-500">{p.stock === null ? "在庫: 無制限" : `在庫: 残り${p.stock}`}</p>
                    </div>
                    <Points value={p.cost} className="shrink-0 text-lg text-amber-600" />
                  </div>
                  <ActionForm
                    action={exchangeAction.bind(null, p.id)}
                    confirm={`「${p.name}」を ${p.cost}pt で交換申請します。よろしいですか?`}
                    className="mt-3"
                  >
                    <SubmitButton className="btn-primary w-full" disabled={soldOut || short}>
                      {soldOut ? "在庫切れ" : short ? "ポイントが足りません" : "交換を申請する"}
                    </SubmitButton>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {requests.length > 0 && (
        <section>
          <h2 className="h2 mb-2">あなたの交換申請</h2>
          <ul className="card divide-y divide-gray-100 py-1">
            {requests.map((r) => (
              <li key={r.id} className="py-2.5 text-sm">
                <div className="flex justify-between">
                  <b>{r.prize.name}</b>
                  <span className="tabular-nums">{r.cost}pt</span>
                </div>
                <p className="text-xs text-gray-500">
                  {STATUS[r.status]}・{formatJst(r.createdAt)}
                  {r.note && `・${r.note}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
