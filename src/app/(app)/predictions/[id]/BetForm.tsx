"use client";
import { useState } from "react";
import { placeBetAction } from "@/app/actions/user";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { formatOdds, payoutFor } from "@/lib/odds";

interface Option {
  id: string;
  label: string;
  oddsBp: number;
}

export function BetForm({ predictionId, options, balance }: { predictionId: string; options: Option[]; balance: number }) {
  const [optionId, setOptionId] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const selected = options.find((o) => o.id === optionId);
  const n = /^\d+$/.test(amount) ? Number(amount) : 0;
  const valid = selected && n >= 1 && n <= balance;
  // 表示用の目安。実際の配当はサーバーが投票時のオッズで計算する
  const payout = selected && n > 0 ? payoutFor(n, selected.oddsBp) : 0;

  const add = (v: number) => setAmount(String(Math.min(balance, n + v)));

  return (
    <ActionForm
      action={placeBetAction.bind(null, predictionId)}
      className="card space-y-4"
      confirm={() =>
        selected ? `「${selected.label}」に ${n}pt 賭けます。\n投票後の変更・取消はできません。よろしいですか?` : null
      }
    >
      <h2 className="h2">投票する</h2>
      <fieldset className="space-y-2">
        <legend className="label">どれに賭ける?</legend>
        {options.map((o) => (
          <label
            key={o.id}
            className={`flex cursor-pointer items-center justify-between rounded-xl border-2 px-3 py-3 ${
              optionId === o.id ? "border-brand-600 bg-brand-50" : "border-gray-200"
            }`}
          >
            <span className="flex items-center gap-2">
              <input
                type="radio"
                name="optionId"
                value={o.id}
                checked={optionId === o.id}
                onChange={() => setOptionId(o.id)}
                className="size-4 accent-brand-600"
              />
              <span className="font-bold">{o.label}</span>
            </span>
            <span className="rounded-lg bg-white px-2 py-1 text-sm font-black text-brand-700 ring-1 ring-brand-100">
              ×{formatOdds(o.oddsBp)}
            </span>
          </label>
        ))}
      </fieldset>

      <div>
        <label className="label" htmlFor="amount">
          賭けるポイント（所持 {balance.toLocaleString()}pt）
        </label>
        <input
          id="amount"
          name="amount"
          className="input text-right text-lg font-bold"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, ""))}
        />
        <div className="mt-2 grid grid-cols-4 gap-2">
          {[100, 500, 1000].map((v) => (
            <button key={v} type="button" className="btn-secondary btn-sm" onClick={() => add(v)}>
              +{v}
            </button>
          ))}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAmount(String(balance))}>
            全額
          </button>
        </div>
        {n > balance && <p className="mt-1 text-sm font-bold text-red-600">所持ポイントを超えています</p>}
      </div>

      <div className="rounded-xl bg-amber-50 p-3 text-center">
        <p className="text-xs text-amber-800">当たった場合の配当（賭け金込み）</p>
        <p className="text-2xl font-black text-amber-600 tabular-nums">
          {payout.toLocaleString()}
          <span className="text-sm">pt</span>
        </p>
        {selected && n > 0 && (
          <p className="text-xs text-amber-800">
            {n.toLocaleString()} × {formatOdds(selected.oddsBp)} = {payout.toLocaleString()}（利益 +{(payout - n).toLocaleString()}）
          </p>
        )}
      </div>

      <SubmitButton className="btn-primary w-full py-3 text-base" disabled={!valid}>
        この内容で投票する
      </SubmitButton>
      <p className="text-center text-xs text-gray-500">投票後の変更・取消はできません</p>
    </ActionForm>
  );
}
