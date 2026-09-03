import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState } from "@/components/ui";
import { ReportFilter } from "@/components/report-filter";
import { fmtAmount, fmtPercent, periodLabel } from "@/lib/format";
import { loadReportScope, getAllocated, reportSegments } from "@/lib/reports";

export const metadata = { title: "배부명세서" };

export default async function AllocationReportPage({
  searchParams,
}: PageProps<"/reports/allocation">) {
  await requireProfile();
  const sp = await searchParams;

  const scope = await loadReportScope({
    periodId: typeof sp.period === "string" ? sp.period : undefined,
    cumulative: sp.mode === "cumulative",
  });

  if (!scope) {
    return (
      <>
        <PageHeader title="배부명세서" />
        <Card>
          <EmptyState>회계기간을 먼저 등록하세요.</EmptyState>
        </Card>
      </>
    );
  }

  const segments = reportSegments(scope);
  const businessSegments = segments.filter((s) => s.kind === "business");
  const commonSegments = segments.filter((s) => s.kind === "common");

  const rows = scope.accounts
    .filter((a) => a.type === "revenue" || a.type === "expense")
    .map((a) => {
      const allocated = businessSegments.map((s) => getAllocated(scope, a.id, s.id));
      const fromCommon = commonSegments.reduce((sum, s) => sum + getAllocated(scope, a.id, s.id), 0);
      const total = allocated.reduce((s, v) => s + v, 0);
      return { ...a, allocated, fromCommon, total };
    })
    .filter((r) => r.total !== 0 || r.fromCommon !== 0);

  const columnTotals = businessSegments.map((_, i) =>
    rows.reduce((s, r) => s + r.allocated[i], 0),
  );
  const grandTotal = columnTotals.reduce((s, v) => s + v, 0);

  const csvHref = `/reports/allocation/csv?period=${scope.period.id}&mode=${scope.cumulative ? "cumulative" : "month"}`;

  return (
    <>
      <PageHeader
        title="배부명세서"
        description={`${periodLabel(scope.period)} ${scope.cumulative ? "누계" : "당월"} · 공통비가 각 사업단위로 배부된 내역입니다.`}
      />

      <ReportFilter
        periods={scope.periods}
        period={scope.period}
        cumulative={scope.cumulative}
        csvHref={csvHref}
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState>
            배부 내역이 없습니다.{" "}
            <Link href="/allocation" className="underline">공통비 배부</Link> 에서 배부를 실행하세요.
          </EmptyState>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50">계정과목</th>
                  <th className="text-right">배부대상액</th>
                  {businessSegments.map((s) => (
                    <th key={s.id} className="text-right">{s.name}</th>
                  ))}
                  <th className="text-right">배부합계</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="sticky left-0 z-10 bg-white hover:bg-slate-50">
                      <span className="font-mono text-xs text-slate-400">{r.code}</span> {r.name}
                    </td>
                    <td className="num text-slate-500">{fmtAmount(-r.fromCommon)}</td>
                    {r.allocated.map((v, i) => (
                      <td key={i} className="num">
                        {fmtAmount(v)}
                        {r.total !== 0 && v !== 0 && (
                          <div className="text-[10px] font-normal text-slate-400">
                            {fmtPercent(v / r.total)}
                          </div>
                        )}
                      </td>
                    ))}
                    <td className="num font-medium">{fmtAmount(r.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200 font-bold">
                  <td className="sticky left-0 z-10 bg-slate-200 px-3 py-2">합계</td>
                  <td className="num px-3 py-2">{fmtAmount(-grandTotal)}</td>
                  {columnTotals.map((v, i) => (
                    <td key={i} className="num px-3 py-2">
                      {fmtAmount(v)}
                      {grandTotal !== 0 && (
                        <div className="text-[10px] font-normal text-slate-500">
                          {fmtPercent(v / grandTotal)}
                        </div>
                      )}
                    </td>
                  ))}
                  <td className="num px-3 py-2">{fmtAmount(grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
