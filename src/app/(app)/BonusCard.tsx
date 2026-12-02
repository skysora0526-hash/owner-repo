"use client";
import { useActionState } from "react";
import { claimBonusAction } from "@/app/actions/user";
import { FormMessage } from "@/components/ActionForm";

export function BonusCard({ claimed, amount }: { claimed: boolean; amount: number }) {
  const [state, action, pending] = useActionState(claimBonusAction, null);
  if (claimed && !state) {
    return (
      <div className="card flex items-center gap-3 py-3">
        <span className="text-2xl">✅</span>
        <p className="muted">今日のログインボーナスは受け取り済み。また明日!</p>
      </div>
    );
  }
  return (
    <form action={action} className="card bg-gradient-to-r from-amber-50 to-orange-50">
      <div className="flex items-center gap-3">
        <span className="text-3xl">🎁</span>
        <div className="flex-1">
          <p className="font-bold">毎日ログインボーナス</p>
          <p className="muted">今日の分 +{amount}pt を受け取れます</p>
        </div>
        {!state?.ok && (
          <button className="btn-primary" disabled={pending}>
            {pending ? "処理中…" : "受け取る"}
          </button>
        )}
      </div>
      <FormMessage state={state} />
    </form>
  );
}
