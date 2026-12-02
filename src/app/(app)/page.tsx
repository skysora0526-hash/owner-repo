import Link from "next/link";
import { requireUser } from "@/server/session";
import { listPredictionsForUser, isBettingOpen } from "@/server/predictions";
import { hasClaimedLoginBonus } from "@/server/bonus";
import { getSettings } from "@/server/settings";
import { formatJst } from "@/lib/time";
import { formatOdds } from "@/lib/odds";
import { PredictionBadge } from "@/components/PredictionBadge";
import { BonusCard } from "./BonusCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser();
  const [list, claimed, settings] = await Promise.all([
    listPredictionsForUser(user.id),
    hasClaimedLoginBonus(user.id),
    getSettings(),
  ]);
  const now = new Date();
  const open = list.filter((p) => isBettingOpen(p, now));
  const others = list.filter((p) => !isBettingOpen(p, now));

  return (
    <div className="space-y-5">
      {settings.loginBonus > 0 && <BonusCard claimed={claimed} amount={settings.loginBonus} />}

      <section>
        <h2 className="h2 mb-2">受付中の予想</h2>
        {open.length === 0 ? (
          <p className="card muted">今は受付中の予想がありません</p>
        ) : (
          <ul className="space-y-3">{open.map((p) => <PredictionCard key={p.id} p={p} />)}</ul>
        )}
      </section>

      {others.length > 0 && (
        <section>
          <h2 className="h2 mb-2">締切・終了した予想</h2>
          <ul className="space-y-3">{others.map((p) => <PredictionCard key={p.id} p={p} />)}</ul>
        </section>
      )}
    </div>
  );
}

type Item = Awaited<ReturnType<typeof listPredictionsForUser>>[number];

function PredictionCard({ p }: { p: Item }) {
  const myBet = p.bets[0];
  const myOption = myBet && p.options.find((o) => o.id === myBet.optionId);
  return (
    <li>
      <Link href={`/predictions/${p.id}`} className="card block transition hover:ring-brand-500">
        <div className="mb-1 flex items-center justify-between gap-2">
          <PredictionBadge status={p.status} closesAt={p.closesAt} />
          <span className="text-xs text-gray-500">締切 {formatJst(p.closesAt)}</span>
        </div>
        <p className="font-bold">{p.title}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {p.options.map((o) => (
            <span
              key={o.id}
              className={`rounded-lg px-2 py-1 text-xs ${
                p.resolvedOptionId === o.id ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-700"
              }`}
            >
              {o.label} <b>×{formatOdds(o.oddsBp)}</b>
            </span>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
          <span>{p._count.bets}人が投票</span>
          {myBet ? (
            <span className="font-bold text-brand-600">
              あなた: {myOption?.label} に {myBet.amount}pt
              {myBet.status === "WON" && ` → 的中 +${myBet.payout}pt 🎉`}
              {myBet.status === "LOST" && " → はずれ"}
              {myBet.status === "REFUNDED" && " → 返却"}
            </span>
          ) : (
            isBettingOpen(p) && <span className="font-bold text-green-700">未投票</span>
          )}
        </div>
      </Link>
    </li>
  );
}
