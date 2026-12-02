import { createPredictionAction } from "@/app/actions/admin";
import { toJstLocalInput } from "@/lib/time";
import { PredictionForm } from "../PredictionForm";

export default function NewPredictionPage() {
  const tomorrow = new Date(Date.now() + 86400_000);
  tomorrow.setUTCMinutes(0);
  return (
    <div className="space-y-3">
      <h1 className="h1">新しい予想</h1>
      <p className="muted">公開すると投票受付が始まり、以降オッズは変更できません。迷ったら下書き保存してください。</p>
      <PredictionForm
        action={createPredictionAction}
        isNew
        initial={{ title: "", description: "", closesAt: toJstLocalInput(tomorrow), options: [{ label: "", odds: "2.00" }, { label: "", odds: "2.00" }] }}
      />
    </div>
  );
}
