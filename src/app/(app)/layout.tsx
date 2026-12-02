import Link from "next/link";
import { requireUser } from "@/server/session";
import { BottomNav } from "@/components/BottomNav";
import { Points } from "@/components/Points";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-2.5">
          <Link href="/" className="font-black">🎯 みんなで予想</Link>
          <div className="flex items-center gap-2">
            {user.role === "ADMIN" && (
              <Link href="/admin" className="badge bg-gray-900 text-white">管理</Link>
            )}
            <Link href="/history?tab=points" className="rounded-full bg-amber-50 px-3 py-1 text-amber-700 ring-1 ring-amber-200">
              <Points value={user.balance} />
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-28 pt-4">{children}</main>
      <BottomNav />
    </>
  );
}
