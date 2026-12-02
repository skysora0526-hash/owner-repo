import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { registerAction } from "@/app/actions/auth";

export default function RegisterPage() {
  return (
    <div className="card">
      <h2 className="h2 mb-4">新規登録</h2>
      <ActionForm action={registerAction} className="space-y-4">
        <div>
          <label className="label" htmlFor="inviteCode">招待コード</label>
          <input id="inviteCode" name="inviteCode" className="input" autoComplete="off" required />
        </div>
        <div>
          <label className="label" htmlFor="nickname">ニックネーム（20文字まで）</label>
          <input id="nickname" name="nickname" className="input" autoComplete="username" maxLength={20} required />
        </div>
        <div>
          <label className="label" htmlFor="password">パスワード（6文字以上）</label>
          <input id="password" name="password" type="password" className="input" autoComplete="new-password" minLength={6} required />
        </div>
        <div>
          <label className="label" htmlFor="password2">パスワード（確認）</label>
          <input id="password2" name="password2" type="password" className="input" autoComplete="new-password" minLength={6} required />
        </div>
        <SubmitButton className="btn-primary w-full">登録してはじめる</SubmitButton>
      </ActionForm>
      <p className="muted mt-4 text-center">
        登録済みの人は <Link href="/login" className="font-bold text-brand-600 underline">ログイン</Link>
      </p>
    </div>
  );
}
