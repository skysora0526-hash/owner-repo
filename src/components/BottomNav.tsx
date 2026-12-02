"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "予想", icon: "🎯" },
  { href: "/history", label: "履歴", icon: "📜" },
  { href: "/shop", label: "ショップ", icon: "🎁" },
  { href: "/games", label: "ゲーム", icon: "🎮" },
  { href: "/me", label: "マイ", icon: "👤" },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-xl">
        {ITEMS.map((it) => {
          const active = it.href === "/" ? path === "/" || path.startsWith("/predictions") : path.startsWith(it.href);
          return (
            <li key={it.href} className="flex-1">
              <Link
                href={it.href}
                className={`flex flex-col items-center py-2 text-[11px] font-bold ${active ? "text-brand-600" : "text-gray-500"}`}
              >
                <span className="text-xl leading-6">{it.icon}</span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
