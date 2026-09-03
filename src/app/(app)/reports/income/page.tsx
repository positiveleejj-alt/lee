import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState } from "@/components/ui";
import { ReportFilter } from "@/components/report-filter";
import { fmtAmount, periodLabel } from "@/lib/format";
import {
  loadReportScope,
  groupAccounts,
  reportSegments,
  sumColumns,
} from "@/lib/reports";

export const metadata = { title: "구분손익계산서" };

export default async function IncomeReportPage({ searchParams }: PageProps<"/reports/income">) {
  await requireProfile();
  const sp = await searchParams;

  const scope = await loadReportScope({
    periodId: typeof sp.period === "string" ? sp.period : undefined,
    cumulative: sp.mode === "cumulative",
  });

  if (!scope) {
    return (
      <>
        <PageHeader title="구분손익계산서" />
        <Card>
          <EmptyState>회계기간을 먼저 등록하세요.</EmptyState>
        </Card>
      </>
    );
  }

  const segments = reportSegments(scope);
  const revenueGroups = groupAccounts(scope, ["revenue"], segments);
  const expenseGroups = groupAccounts(scope, ["expense"], segments);

  const revenueRows = revenueGroups.flatMap((g) => g.accounts);
  const expenseRows = expenseGroups.flatMap((g) => g.accounts);
  const revenueTotal = sumColumns(revenueRows, segments.length);
  const expenseTotal = sumColumns(expenseRows, segments.length);
  const profit = revenueTotal.map((v, i) => v - expenseTotal[i]);

  const grand = (arr: number[]) => arr.reduce((s, v) => s + v, 0);

  const csvHref = `/reports/income/csv?period=${scope.period.id}&mode=${scope.cumulative ? "cumulative" : "month"}`;

  return (
    <>
      <PageHeader
        title="구분손익계산서"
        description={`${periodLabel(scope.period)} ${scope.cumulative ? "누계" : "당월"} · 승인 전표 및 배부 반영 기준`}
      />

      <ReportFilter
        periods={scope.periods}
        period={scope.period}
        cumulative={scope.cumulative}
        csvHref={csvHref}
      />

      {revenueRows.length === 0 && expenseRows.length === 0 ? (
        <Card>
          <EmptyState>표시할 손익 자료가 없습니다. 승인된 전표가 있는지 확인하세요.</EmptyState>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50">계정과목</th>
                  {segments.map((s) => (
                    <th key={s.id} className="text-right">
                      {s.name}
                      {s.kind === "common" && (
                        <div className="text-[10px] font-normal text-violet-600">공통</div>
                      )}
                    </th>
                  ))}
                  <th className="text-right">합계</th>
                </tr>
              </thead>
              <tbody>
                <SectionHeader label="영업수익 및 기타수익" colSpan={segments.length + 2} />
                {revenueGroups.map((g) => (
                  <CategoryBlock key={`rev-${g.category}`} category={g.category} accounts={g.accounts} segmentCount={segments.length} />
                ))}
                <TotalRow label="수익 합계" amounts={revenueTotal} total={grand(revenueTotal)} />

                <SectionHeader label="비용" colSpan={segments.length + 2} />
                {expenseGroups.map((g) => (
                  <CategoryBlock key={`exp-${g.category}`} category={g.category} accounts={g.accounts} segmentCount={segments.length} />
                ))}
                <TotalRow label="비용 합계" amounts={expenseTotal} total={grand(expenseTotal)} />
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 font-bold text-white">
                  <td className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5">당기순이익</td>
                  {profit.map((v, i) => (
                    <td key={i} className="num px-3 py-2.5">{fmtAmount(v)}</td>
                  ))}
                  <td className="num px-3 py-2.5">{fmtAmount(grand(profit))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

function SectionHeader({ label, colSpan }: { label: string; colSpan: number }) {
  return (
    <tr className="bg-slate-100">
      <td colSpan={colSpan} className="px-3 py-1.5 text-xs font-bold text-slate-700">
        {label}
      </td>
    </tr>
  );
}

function CategoryBlock({
  category,
  accounts,
  segmentCount,
}: {
  category: string;
  accounts: { id: string; code: string; name: string; amounts: number[]; total: number }[];
  segmentCount: number;
}) {
  const subtotal = sumColumns(accounts, segmentCount);
  return (
    <>
      {accounts.map((a) => (
        <tr key={a.id} className="hover:bg-slate-50">
          <td className="sticky left-0 z-10 bg-white pl-6 hover:bg-slate-50">
            <span className="font-mono text-xs text-slate-400">{a.code}</span> {a.name}
          </td>
          {a.amounts.map((v, i) => (
            <td key={i} className="num">{fmtAmount(v)}</td>
          ))}
          <td className="num font-medium">{fmtAmount(a.total)}</td>
        </tr>
      ))}
      <tr className="bg-slate-50/70 text-slate-700">
        <td className="sticky left-0 z-10 bg-slate-50 pl-3 text-xs font-semibold">{category} 소계</td>
        {subtotal.map((v, i) => (
          <td key={i} className="num text-xs font-medium">{fmtAmount(v)}</td>
        ))}
        <td className="num text-xs font-semibold">
          {fmtAmount(subtotal.reduce((s, v) => s + v, 0))}
        </td>
      </tr>
    </>
  );
}

function TotalRow({ label, amounts, total }: { label: string; amounts: number[]; total: number }) {
  return (
    <tr className="bg-slate-200 font-semibold">
      <td className="sticky left-0 z-10 bg-slate-200 px-3 py-2">{label}</td>
      {amounts.map((v, i) => (
        <td key={i} className="num px-3 py-2">{fmtAmount(v)}</td>
      ))}
      <td className="num px-3 py-2">{fmtAmount(total)}</td>
    </tr>
  );
}
