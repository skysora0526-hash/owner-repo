import Link from "next/link";
import { listUsers } from "@/server/admin";

export const dynamic = "force-dynamic";

export default async function AdminUsers() {
  const users = await listUsers();
  return (
    <div className="space-y-3">
      <h1 className="h1">ユーザー（{users.length}人）</h1>
      <ul className="card divide-y divide-gray-100 py-1">
        {users.map((u) => (
          <li key={u.id}>
            <Link href={`/admin/users/${u.id}`} className="flex items-center justify-between py-2.5">
              <span className="font-bold">
                {u.nickname}
                {u.role === "ADMIN" && <span className="badge ml-1 bg-gray-900 text-white">管理者</span>}
              </span>
              <span className="tabular-nums font-bold text-amber-600">{u.balance.toLocaleString()}pt ›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
