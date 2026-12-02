import Link from "next/link";
import { requireAdmin } from "@/server/session";

const LINKS = [
  { href: "/admin", label: "トップ" },
  { href: "/admin/predictions", label: "予想" },
  { href: "/admin/prizes", label: "景品" },
  { href: "/admin/exchanges", label: "交換申請" },
  { href: "/admin/users", label: "ユーザー" },
  { href: "/admin/settings", label: "設定" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <nav className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="shrink-0 rounded-full bg-gray-900 px-3 py-1.5 text-xs font-bold text-white">
            {l.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
