import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/types";
import { SideNav } from "@/components/nav";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
        <Link href="/dashboard" className="flex items-baseline gap-2">
          <span className="text-base font-bold text-slate-900">구분회계 시스템</span>
          <span className="hidden text-xs text-slate-400 sm:inline">Segment Accounting</span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-600">
            {profile.full_name || profile.email}
            <span className="ml-1.5 badge bg-slate-100 text-slate-600">
              {ROLE_LABEL[profile.role]}
            </span>
          </span>
          <form action={logout}>
            <button type="submit" className="btn-secondary btn-sm">
              로그아웃
            </button>
          </form>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="w-48 shrink-0 border-r border-slate-200 bg-slate-100">
          <SideNav />
        </aside>
        <main className="min-w-0 flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
