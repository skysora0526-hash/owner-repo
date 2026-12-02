import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <div className="mb-6 text-center">
        <div className="text-5xl">🎯</div>
        <h1 className="mt-2 text-2xl font-black">みんなで予想</h1>
        <p className="muted">友達とポイントを賭けて遊ぼう</p>
      </div>
      {children}
    </main>
  );
}
