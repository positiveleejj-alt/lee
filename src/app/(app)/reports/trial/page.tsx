import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { fmtAmount, periodLabel } from "@/lib/format";
import { loadReportScope } from "@/lib/reports";
import { ACCOUNT_TYPE_LABEL, type SegmentBalanceRow } from "@/lib/types";

export const metadata = { title: "합계잔액시산표" };

export default async function TrialBalancePage({ searchParams }: PageProps<"/reports/trial">) {
  await requireProfile();
  const sp = await searchParams;
  const segmentFilter = typeof sp.segment === "string" ? sp.segment : "";

  const scope = await loadReportScope({
    periodId: typeof sp.period === "string" ? sp.period : undefined,
    cumulative: sp.mode === "cumulative",
  });

  if (!scope) {
    return (
      <>
        <PageHeader title="합계잔액시산표" />
        <Card>
          <EmptyState>회계기간을 먼저 등록하세요.</EmptyState>
        </Card>
      </>
    );
  }

  // 차변/대변 합계는 뷰에서 직접 읽는다
  const supabase = await createClient();
  let q = supabase
    .from("v_segment_balances")
    .select("*")
    .eq("fiscal_year", scope.period.fiscal_year);
  q = scope.cumulative
    ? q.lte("period_no", scope.period.period_no)
    : q.eq("period_no", scope.period.period_no);
  if (segmentFilter) q = q.eq("segment_id", segmentFilter);

  const { data } = await q;

  const byAccount = new Map<string, { debit: number; credit: number }>();
  for (const row of (data ?? []) as SegmentBalanceRow[]) {
    const cur = byAccount.get(row.account_id) ?? { debit: 0, credit: 0 };
    cur.debit += Number(row.debit);
    cur.credit += Number(row.credit);
    byAccount.set(row.account_id, cur);
  }

  const rows = scope.accounts
    .map((a) => {
      const t = byAccount.get(a.id);
      if (!t || (t.debit === 0 && t.credit === 0)) return null;
      const net = t.debit - t.credit;
      return {
        ...a,
        debitSum: t.debit,
        creditSum: t.credit,
        debitBalance: net > 0 ? net : 0,
        creditBalance: net < 0 ? -net : 0,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  const totals = rows.reduce(
    (acc, r) => ({
      debitBalance: acc.debitBalance + r.debitBalance,
      debitSum: acc.debitSum + r.debitSum,
      creditSum: acc.creditSum + r.creditSum,
      creditBalance: acc.creditBalance + r.creditBalance,
    }),
    { debitBalance: 0, debitSum: 0, creditSum: 0, creditBalance: 0 },
  );

  const balanced = totals.debitSum === totals.creditSum;
  const csvHref = `/reports/trial/csv?period=${scope.period.id}&mode=${scope.cumulative ? "cumulative" : "month"}&segment=${segmentFilter}`;
  const selectedSegment = scope.segments.find((s) => s.id === segmentFilter);

  return (
    <>
      <PageHeader
        title="합계잔액시산표"
        description={`${periodLabel(scope.period)} ${scope.cumulative ? "누계" : "당월"}${selectedSegment ? ` · ${selectedSegment.name}` : " · 전체 구분단위"}`}
      />

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="period">회계기간</label>
          <select id="period" name="period" defaultValue={scope.period.id} className="input w-44">
            {scope.periods.map((p) => (
              <option key={p.id} value={p.id}>{periodLabel(p)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="segment">구분단위</label>
          <select id="segment" name="segment" defaultValue={segmentFilter} className="input w-40">
            <option value="">전체</option>
            {scope.segments.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="mode">조회방식</label>
          <select id="mode" name="mode" defaultValue={scope.cumulative ? "cumulative" : "month"} className="input w-28">
            <option value="month">당월</option>
            <option value="cumulative">누계</option>
          </select>
        </div>
        <button type="submit" className="btn-secondary">조회</button>
        <a href={csvHref} className="btn-secondary">CSV 내려받기</a>
      </form>

      {!balanced && rows.length > 0 && (
        <Alert>
          차변 합계와 대변 합계가 일치하지 않습니다. 데이터를 확인하세요. 차액{" "}
          {fmtAmount(totals.debitSum - totals.creditSum)}
        </Alert>
      )}

      <Card>
        {rows.length === 0 ? (
          <EmptyState>표시할 자료가 없습니다.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th colSpan={2} className="text-center">차변</th>
                  <th rowSpan={2} className="text-center align-middle">계정과목</th>
                  <th colSpan={2} className="text-center">대변</th>
                </tr>
                <tr>
                  <th className="text-right">잔액</th>
                  <th className="text-right">합계</th>
                  <th className="text-right">합계</th>
                  <th className="text-right">잔액</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="num">{fmtAmount(r.debitBalance)}</td>
                    <td className="num text-slate-500">{fmtAmount(r.debitSum)}</td>
                    <td>
                      <span className="font-mono text-xs text-slate-400">{r.code}</span> {r.name}
                      <span className="ml-1.5 text-xs text-slate-400">
                        {ACCOUNT_TYPE_LABEL[r.type]}
                      </span>
                    </td>
                    <td className="num text-slate-500">{fmtAmount(r.creditSum)}</td>
                    <td className="num">{fmtAmount(r.creditBalance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200 font-bold">
                  <td className="num px-3 py-2">{fmtAmount(totals.debitBalance)}</td>
                  <td className="num px-3 py-2">{fmtAmount(totals.debitSum)}</td>
                  <td className="px-3 py-2 text-center">합계</td>
                  <td className="num px-3 py-2">{fmtAmount(totals.creditSum)}</td>
                  <td className="num px-3 py-2">{fmtAmount(totals.creditBalance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
