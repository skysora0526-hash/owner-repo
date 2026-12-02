import { prisma } from "@/server/db";
import { deletePrizeAction, savePrizeAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ActionForm";

export const dynamic = "force-dynamic";

function PrizeFields({ p }: { p?: { name: string; description: string; cost: number; stock: number | null } }) {
  return (
    <div className="space-y-2">
      <input name="name" className="input" placeholder="景品名" defaultValue={p?.name} required />
      <textarea name="description" className="input" placeholder="説明（任意）" defaultValue={p?.description} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-bold text-gray-600">
          必要ポイント
          <input name="cost" className="input" inputMode="numeric" defaultValue={p?.cost} required />
        </label>
        <label className="text-xs font-bold text-gray-600">
          在庫（空欄=無制限）
          <input name="stock" className="input" inputMode="numeric" defaultValue={p?.stock ?? ""} />
        </label>
      </div>
    </div>
  );
}

export default async function AdminPrizes() {
  const prizes = await prisma.prize.findMany({ where: { deletedAt: null }, orderBy: { cost: "asc" } });
  return (
    <div className="space-y-4">
      <h1 className="h1">景品の管理</h1>
      <ActionForm action={savePrizeAction.bind(null, null)} className="card space-y-3" resetOnSuccess>
        <h2 className="h2">景品を追加</h2>
        <PrizeFields />
        <SubmitButton>追加</SubmitButton>
      </ActionForm>
      <ul className="space-y-2">
        {prizes.map((p) => (
          <li key={p.id} className="card">
            <details>
              <summary className="cursor-pointer">
                <b>{p.name}</b> — {p.cost.toLocaleString()}pt / 在庫 {p.stock ?? "∞"}
              </summary>
              <ActionForm action={savePrizeAction.bind(null, p.id)} className="mt-3 space-y-2">
                <PrizeFields p={p} />
                <SubmitButton>保存</SubmitButton>
              </ActionForm>
              <ActionForm action={deletePrizeAction.bind(null, p.id)} confirm={`「${p.name}」を削除しますか?`} className="mt-2">
                <SubmitButton className="btn-secondary btn-sm">削除</SubmitButton>
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
