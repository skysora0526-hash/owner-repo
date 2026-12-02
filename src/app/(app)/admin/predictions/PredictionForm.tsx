"use client";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import type { ActionState } from "@/app/actions/result";

interface Props {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  initial?: { title: string; description: string; closesAt: string; options: { label: string; odds: string }[] };
  /** 公開後は選択肢・オッズを変更不可 */
  optionsLocked?: boolean;
  isNew?: boolean;
}

export function PredictionForm({ action, initial, optionsLocked, isNew }: Props) {
  const [options, setOptions] = useState(
    initial?.options ?? [
      { label: "", odds: "2.00" },
      { label: "", odds: "2.00" },
    ],
  );
  const update = (i: number, key: "label" | "odds", v: string) =>
    setOptions((os) => os.map((o, j) => (j === i ? { ...o, [key]: v } : o)));

  return (
    <ActionForm action={action} className="card space-y-4">
      <div>
        <label className="label">タイトル</label>
        <input name="title" className="input" defaultValue={initial?.title} maxLength={100} required />
      </div>
      <div>
        <label className="label">説明（任意）</label>
        <textarea name="description" className="input min-h-20" defaultValue={initial?.description} />
      </div>
      <div>
        <label className="label">投票締切（日本時間）</label>
        <input name="closesAt" type="datetime-local" className="input" defaultValue={initial?.closesAt} required />
      </div>
      <div>
        <label className="label">選択肢とオッズ（賭け金込みの倍率・1.01以上・小数第2位まで）</label>
        {optionsLocked && (
          <p className="mb-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            公開済みのため、選択肢とオッズは変更できません
          </p>
        )}
        <div className="space-y-2">
          {options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input
                name="optionLabel"
                className="input flex-1"
                placeholder={`選択肢${i + 1}`}
                value={o.label}
                onChange={(e) => update(i, "label", e.target.value)}
                readOnly={optionsLocked}
              />
              <div className="relative w-28">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">×</span>
                <input
                  name="optionOdds"
                  className="input pl-7 text-right"
                  inputMode="decimal"
                  value={o.odds}
                  onChange={(e) => update(i, "odds", e.target.value)}
                  readOnly={optionsLocked}
                />
              </div>
              {!optionsLocked && options.length > 2 && (
                <button type="button" className="btn-secondary px-3" onClick={() => setOptions((os) => os.filter((_, j) => j !== i))}>
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        {!optionsLocked && (
          <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => setOptions((os) => [...os, { label: "", odds: "2.00" }])}>
            ＋ 選択肢を追加
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {isNew ? (
          <>
            <SubmitButton name="intent" value="draft" className="btn-secondary">下書き保存</SubmitButton>
            <SubmitButton name="intent" value="publish">作成して公開（投票受付開始）</SubmitButton>
          </>
        ) : (
          <SubmitButton>保存</SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}
