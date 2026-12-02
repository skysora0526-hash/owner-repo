import Link from "next/link";
import { requireUser } from "@/server/session";
import { changePasswordAction, logoutAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { Points } from "@/components/Points";

export default async function MePage() {
  const user = await requireUser();
  return (
    <div className="space-y-4">
      <div className="card text-center">
        <p className="muted">ようこそ</p>
        <p className="text-2xl font-black">{user.nickname}</p>
        <Points value={user.balance} className="mt-1 block text-3xl text-amber-600" />
      </div>

      {user.role === "ADMIN" && (
        <Link href="/admin" className="btn w-full bg-gray-900 text-white">🛠 管理画面へ</Link>
      )}

      <details className="card">
        <summary className="cursor-pointer font-bold">パスワードを変更する</summary>
        <ActionForm action={changePasswordAction} className="mt-3 space-y-3" resetOnSuccess>
          <input name="current" type="password" className="input" placeholder="現在のパスワード" autoComplete="current-password" required />
          <input name="next" type="password" className="input" placeholder="新しいパスワード（6文字以上）" autoComplete="new-password" required />
          <input name="next2" type="password" className="input" placeholder="新しいパスワード（確認）" autoComplete="new-password" required />
          <SubmitButton>変更する</SubmitButton>
        </ActionForm>
      </details>

      <div className="card text-sm text-gray-600">
        <p className="font-bold text-gray-800">📱 ホーム画面に追加するとアプリのように使えます</p>
        <p className="mt-1">iPhone: Safari の共有ボタン →「ホーム画面に追加」</p>
        <p>Android: Chrome のメニュー →「ホーム画面に追加」/「アプリをインストール」</p>
      </div>

      <form action={logoutAction}>
        <button className="btn-secondary w-full">ログアウト</button>
      </form>
    </div>
  );
}
