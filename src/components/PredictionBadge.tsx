import type { PredictionStatus } from "@prisma/client";

export function PredictionBadge({ status, closesAt }: { status: PredictionStatus; closesAt: Date }) {
  const now = new Date();
  if (status === "DRAFT") return <span className="badge bg-gray-200 text-gray-700">下書き</span>;
  if (status === "CANCELLED") return <span className="badge bg-gray-200 text-gray-600">中止</span>;
  if (status === "RESOLVED") return <span className="badge bg-purple-100 text-purple-700">結果確定</span>;
  if (closesAt <= now) return <span className="badge bg-amber-100 text-amber-800">締切・結果待ち</span>;
  return <span className="badge bg-green-100 text-green-700">受付中</span>;
}
