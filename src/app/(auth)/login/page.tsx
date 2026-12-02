import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { loginAction } from "@/app/actions/auth";

export default function LoginPage() {
  return (
    <div className="card">
      <h2 className="h2 mb-4">ログイン</h2>
      <ActionForm action={loginAction} className="space-y-4">
        <div>
          <label className="label" htmlFor="nickname">ニックネーム</label>
          <input id="nickname" name="nickname" className="input" autoComplete="username" required />
        </div>
        <div>
          <label className="label" htmlFor="password">パスワード</label>
          <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
        </div>
        <SubmitButton className="btn-primary w-full">ログイン</SubmitButton>
      </ActionForm>
      <p className="muted mt-4 text-center">
        はじめての人は <Link href="/register" className="font-bold text-brand-600 underline">新規登録</Link>
      </p>
      <p className="mt-2 text-center text-xs text-gray-400">パスワードを忘れたら管理者に再設定してもらってください</p>
    </div>
  );
}
