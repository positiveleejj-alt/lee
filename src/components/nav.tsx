"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS: { title: string; items: { href: string; label: string }[] }[] = [
  {
    title: "결산",
    items: [
      { href: "/dashboard", label: "대시보드" },
      { href: "/entries", label: "전표" },
      { href: "/allocation", label: "공통비 배부" },
      { href: "/periods", label: "회계기간 마감" },
    ],
  },
  {
    title: "보고서",
    items: [
      { href: "/reports/income", label: "구분손익계산서" },
      { href: "/reports/balance", label: "구분재무상태표" },
      { href: "/reports/trial", label: "합계잔액시산표" },
      { href: "/reports/allocation", label: "배부명세서" },
    ],
  },
  {
    title: "기준정보",
    items: [
      { href: "/segments", label: "구분단위" },
      { href: "/accounts", label: "계정과목" },
      { href: "/rules", label: "배부기준" },
      { href: "/users", label: "사용자" },
    ],
  },
  {
    title: "외부 연계",
    items: [
      { href: "/law", label: "법령 검색" },
      { href: "/alio", label: "알리오 채용정보" },
    ],
  },
];

export function SideNav() {
  const pathname = usePathname();

  return (
    <nav className="space-y-6 p-4">
      {SECTIONS.map((section) => (
        <div key={section.title}>
          <div className="mb-1 px-2 text-xs font-semibold tracking-wide text-slate-400">
            {section.title}
          </div>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`block rounded-md px-2 py-1.5 text-sm transition ${
                      active
                        ? "bg-slate-900 font-medium text-white"
                        : "text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
