import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { q1, num } from "@/lib/db";
import { AdminNav } from "@/components/AdminNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const counts = await q1(
    `SELECT
       (SELECT COUNT(*) FROM deposits WHERE status = 'pending') AS deposits,
       (SELECT COUNT(*) FROM withdrawals WHERE status = 'pending') AS withdrawals`,
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Operator console</p>
          <h1 className="display mt-1.5 text-2xl text-parchment">The Warden's Desk</h1>
          <p className="mt-1 text-xs text-muted">
            Signed in as <span className="text-gold-bright">{admin.username}</span> · single-operator mode
          </p>
        </div>
        <Link href="/" className="btn btn-ghost !py-1.5 !text-[0.65rem]">
          View the floor →
        </Link>
      </div>

      <div className="mt-4">
        <AdminNav deposits={num(counts?.deposits)} withdrawals={num(counts?.withdrawals)} />
      </div>

      <div className="mt-6">{children}</div>
    </div>
  );
}
