export function Points({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`font-black tabular-nums ${className}`}>
      {value.toLocaleString("ja-JP")}
      <span className="ml-0.5 text-[0.75em]">pt</span>
    </span>
  );
}

export function Signed({ value }: { value: number }) {
  const cls = value > 0 ? "text-green-600" : value < 0 ? "text-red-600" : "text-gray-500";
  return (
    <span className={`font-bold tabular-nums ${cls}`}>
      {value > 0 ? "+" : ""}
      {value.toLocaleString("ja-JP")}
    </span>
  );
}
