import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { ReportFilter } from "@/components/report-filter";
import { fmtAmount, periodLabel } from "@/lib/format";
import { loadReportScope, groupAccounts, reportSegments, sumColumns } from "@/lib/reports";

export const metadata = { title: "구분재무상태표" };

export default async function BalanceReportPage({ searchParams }: PageProps<"/reports/balance">) {
  await requireProfile();
  const sp = await searchParams;

  // 재무상태표는 연초부터의 누계가 기본
  const scope = await loadReportScope({
    periodId: typeof sp.period === "string" ? sp.period : undefined,
    cumulative: sp.mode !== "month",
  });

  if (!scope) {
    return (
      <>
        <PageHeader title="구분재무상태표" />
        <Card>
          <EmptyState>회계기간을 먼저 등록하세요.</EmptyState>
        </Card>
      </>
    );
  }

  const segments = reportSegments(scope);
  const assetGroups = groupAccounts(scope, ["asset"], segments);
  const liabilityGroups = groupAccounts(scope, ["liability"], segments);
  const equityGroups = groupAccounts(scope, ["equity"], segments);
  const revenueRows = groupAccounts(scope, ["revenue"], segments).flatMap((g) => g.accounts);
  const expenseRows = groupAccounts(scope, ["expense"], segments).flatMap((g) => g.accounts);

  const assetTotal = sumColumns(assetGroups.flatMap((g) => g.accounts), segments.length);
  const liabilityTotal = sumColumns(liabilityGroups.flatMap((g) => g.accounts), segments.length);
  const equityBase = sumColumns(equityGroups.flatMap((g) => g.accounts), segments.length);

  // 당기순이익을 자본에 가산해 대차를 맞춘다
  const revenueTotal = sumColumns(revenueRows, segments.length);
  const expenseTotal = sumColumns(expenseRows, segments.length);
  const profit = revenueTotal.map((v, i) => v - expenseTotal[i]);
  const equityTotal = equityBase.map((v, i) => v + profit[i]);
  const liabEquityTotal = liabilityTotal.map((v, i) => v + equityTotal[i]);
  const diff = assetTotal.map((v, i) => v - liabEquityTotal[i]);

  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const unbalanced = diff.some((v) => v !== 0);

  const csvHref = `/reports/balance/csv?period=${scope.period.id}&mode=${scope.cumulative ? "cumulative" : "month"}`;

  return (
    <>
      <PageHeader
        title="구분재무상태표"
        description={`${periodLabel(scope.period)} 기준 ${scope.cumulative ? "연초 누계" : "당월"} · 당기순이익을 자본에 가산해 표시합니다.`}
      />

      <ReportFilter
        periods={scope.periods}
        period={scope.period}
        cumulative={scope.cumulative}
        csvHref={csvHref}
      />

      {unbalanced && (
        <Alert>
          자산과 부채·자본의 합계가 일치하지 않습니다. 기초 잔액 전표가 누락되었을 수 있습니다.
          차액 합계 {fmtAmount(sum(diff))}
        </Alert>
      )}

      <Card>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-slate-50">계정과목</th>
                {segments.map((s) => (
                  <th key={s.id} className="text-right">{s.name}</th>
                ))}
                <th className="text-right">합계</th>
              </tr>
            </thead>
            <tbody>
              <Section label="자산" colSpan={segments.length + 2} />
              {assetGroups.map((g) => (
                <Block key={`a-${g.category}`} category={g.category} accounts={g.accounts} n={segments.length} />
              ))}
              <Total label="자산 총계" amounts={assetTotal} />

              <Section label="부채" colSpan={segments.length + 2} />
              {liabilityGroups.map((g) => (
                <Block key={`l-${g.category}`} category={g.category} accounts={g.accounts} n={segments.length} />
              ))}
              <Total label="부채 총계" amounts={liabilityTotal} />

              <Section label="자본" colSpan={segments.length + 2} />
              {equityGroups.map((g) => (
                <Block key={`e-${g.category}`} category={g.category} accounts={g.accounts} n={segments.length} />
              ))}
              <tr>
                <td className="sticky left-0 z-10 bg-white pl-6">당기순이익</td>
                {profit.map((v, i) => (
                  <td key={i} className="num">{fmtAmount(v)}</td>
                ))}
                <td className="num font-medium">{fmtAmount(sum(profit))}</td>
              </tr>
              <Total label="자본 총계" amounts={equityTotal} />
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 font-bold text-white">
                <td className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5">부채와 자본 총계</td>
                {liabEquityTotal.map((v, i) => (
                  <td key={i} className="num px-3 py-2.5">{fmtAmount(v)}</td>
                ))}
                <td className="num px-3 py-2.5">{fmtAmount(sum(liabEquityTotal))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </>
  );
}

function Section({ label, colSpan }: { label: string; colSpan: number }) {
  return (
    <tr className="bg-slate-100">
      <td colSpan={colSpan} className="px-3 py-1.5 text-xs font-bold text-slate-700">{label}</td>
    </tr>
  );
}

function Block({
  category,
  accounts,
  n,
}: {
  category: string;
  accounts: { id: string; code: string; name: string; amounts: number[]; total: number }[];
  n: number;
}) {
  const sub = sumColumns(accounts, n);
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
      <tr className="bg-slate-50/70">
        <td className="sticky left-0 z-10 bg-slate-50 pl-3 text-xs font-semibold text-slate-700">
          {category} 소계
        </td>
        {sub.map((v, i) => (
          <td key={i} className="num text-xs font-medium">{fmtAmount(v)}</td>
        ))}
        <td className="num text-xs font-semibold">{fmtAmount(sub.reduce((s, v) => s + v, 0))}</td>
      </tr>
    </>
  );
}

function Total({ label, amounts }: { label: string; amounts: number[] }) {
  return (
    <tr className="bg-slate-200 font-semibold">
      <td className="sticky left-0 z-10 bg-slate-200 px-3 py-2">{label}</td>
      {amounts.map((v, i) => (
        <td key={i} className="num px-3 py-2">{fmtAmount(v)}</td>
      ))}
      <td className="num px-3 py-2">{fmtAmount(amounts.reduce((s, v) => s + v, 0))}</td>
    </tr>
  );
}
