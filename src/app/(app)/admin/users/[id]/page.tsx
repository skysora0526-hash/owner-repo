import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/server/db";
import { requireAdmin } from "@/server/session";
import { POINT_SOURCE_LABEL } from "@/server/points";
import { adjustPointsAction, resetPasswordAction, setRoleAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { Points, Signed } from "@/components/Points";
import { formatJst } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireAdmin();
  const user = await prisma.user.findUnique({
    where: { id },
    include: { ledger: { orderBy: { createdAt: "desc" }, take: 50 } },
  });
  if (!user) notFound();

  return (
    <div className="space-y-4">
      <Link href="/admin/users" className="muted">← ユーザー一覧</Link>
      <div className="card">
        <p className="text-xl font-black">{user.nickname}</p>
        <Points value={user.balance} className="text-2xl text-amber-600" />
        <p className="text-xs text-gray-500">登録 {formatJst(user.createdAt)}・{user.role === "ADMIN" ? "管理者" : "一般"}</p>
      </div>

      <ActionForm action={adjustPointsAction.bind(null, user.id)} className="card space-y-2" resetOnSuccess
        confirm="ポイントを調整します。よろしいですか?">
        <h2 className="h2">ポイントの手動付与・減算</h2>
        <input name="amount" className="input" placeholder="例: 500 / -300（減算はマイナス）" inputMode="text" required />
        <input name="reason" className="input" placeholder="理由（必須・本人の履歴に表示）" required />
        <SubmitButton>実行</SubmitButton>
      </ActionForm>

      <ActionForm action={resetPasswordAction.bind(null, user.id)} className="card space-y-2" resetOnSuccess
        confirm="パスワードを再設定します（本人はログアウトされます）。よろしいですか?">
        <h2 className="h2">パスワード再設定</h2>
        <input name="password" className="input" placeholder="新しいパスワード（6文字以上）" required minLength={6} />
        <SubmitButton>再設定</SubmitButton>
      </ActionForm>

      {user.id !== me.id && (
        <ActionForm
          action={setRoleAction.bind(null, user.id, user.role === "ADMIN" ? "USER" : "ADMIN")}
          confirm="権限を変更しますか?"
          className="card"
        >
          <SubmitButton className="btn-secondary">
            {user.role === "ADMIN" ? "管理者権限を外す" : "管理者にする"}
          </SubmitButton>
        </ActionForm>
      )}

      <section className="card">
        <h2 className="h2 mb-1">ポイント履歴（最新50件）</h2>
        <ul className="divide-y divide-gray-100 text-sm">
          {user.ledger.map((r) => (
            <li key={r.id} className="flex justify-between gap-2 py-2">
              <span className="min-w-0">
                <span className="block truncate">{r.reason}</span>
                <span className="text-xs text-gray-500">{POINT_SOURCE_LABEL[r.source] ?? r.source}・{formatJst(r.createdAt)}</span>
              </span>
              <span className="shrink-0 text-right">
                <Signed value={r.amount} />
                <span className="block text-xs text-gray-400">{r.balanceAfter}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
