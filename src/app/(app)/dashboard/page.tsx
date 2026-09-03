import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState, StatTile, StatusBadge, Alert } from "@/components/ui";
import { fmtAmount, fmtDate, periodLabel } from "@/lib/format";
import { loadReportScope, groupAccounts, reportSegments, sumColumns } from "@/lib/reports";
import type { FiscalPeriod, JournalEntry } from "@/lib/types";

export const metadata = { title: "대시보드" };

export default async function DashboardPage() {
  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  const today = new Date().toISOString().slice(0, 10);
  const { data: periodData } = await supabase
    .from("fiscal_periods")
    .select("*")
    .lte("start_date", today)
    .gte("end_date", today)
    .maybeSingle();

  const current = periodData as FiscalPeriod | null;

  const [{ data: draftData }, { data: recentData }, { count: segmentCount }] = await Promise.all([
    supabase.from("journal_entries").select("id", { count: "exact" }).eq("status", "draft"),
    supabase
      .from("journal_entries")
      .select("*, fiscal_periods(fiscal_year, period_no)")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.from("segments").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);

  const draftCount = draftData?.length ?? 0;
  const recent = (recentData ?? []) as (JournalEntry & {
    fiscal_periods: { fiscal_year: number; period_no: number } | null;
  })[];

  const scope = current ? await loadReportScope({ periodId: current.id, cumulative: true }) : null;

  let summary: {
    segments: { id: string; name: string }[];
    revenue: number[];
    expense: number[];
    profit: number[];
  } | null = null;

  if (scope) {
    const segments = reportSegments(scope).filter((s) => s.kind === "business");
    const revenue = sumColumns(
      groupAccounts(scope, ["revenue"], segments).flatMap((g) => g.accounts),
      segments.length,
    );
    const expense = sumColumns(
      groupAccounts(scope, ["expense"], segments).flatMap((g) => g.accounts),
      segments.length,
    );
    summary = {
      segments,
      revenue,
      expense,
      profit: revenue.map((v, i) => v - expense[i]),
    };
  }

  const totalRevenue = summary?.revenue.reduce((s, v) => s + v, 0) ?? 0;
  const totalExpense = summary?.expense.reduce((s, v) => s + v, 0) ?? 0;

  return (
    <>
      <PageHeader
        title="대시보드"
        description={
          current
            ? `${periodLabel(current)} 기준 · 연초 누계 (승인 전표 및 배부 반영)`
            : "오늘 날짜에 해당하는 회계기간이 없습니다."
        }
        actions={
          writable && (
            <>
              <Link href="/entries/new" className="btn-secondary">전표 입력</Link>
              <Link href="/allocation" className="btn-primary">공통비 배부</Link>
            </>
          )
        }
      />

      {!current && (
        <Alert kind="info">
          오늘 날짜가 포함된 회계기간이 없습니다.{" "}
          <Link href="/periods" className="underline">회계기간 마감</Link> 화면에서 연간 기간을
          생성하세요.
        </Alert>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="누계 수익" value={fmtAmount(totalRevenue)} sub={current ? periodLabel(current) : "-"} />
        <StatTile label="누계 비용" value={fmtAmount(totalExpense)} sub={current ? periodLabel(current) : "-"} />
        <StatTile
          label="누계 손익"
          value={fmtAmount(totalRevenue - totalExpense)}
          sub={totalRevenue - totalExpense >= 0 ? "흑자" : "적자"}
        />
        <StatTile
          label="미승인 전표"
          value={String(draftCount)}
          sub={draftCount > 0 ? "마감 전 승인 필요" : "모두 승인됨"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="구분단위별 손익 (연초 누계)"
          actions={
            <Link href="/reports/income" className="btn-secondary btn-sm">
              구분손익계산서
            </Link>
          }
        >
          {!summary || summary.segments.length === 0 ? (
            <EmptyState>
              {segmentCount === 0
                ? "구분단위를 먼저 등록하세요."
                : "표시할 손익 자료가 없습니다."}
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>구분단위</th>
                    <th className="text-right">수익</th>
                    <th className="text-right">비용</th>
                    <th className="text-right">손익</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.segments.map((s, i) => (
                    <tr key={s.id}>
                      <td className="font-medium">{s.name}</td>
                      <td className="num">{fmtAmount(summary.revenue[i])}</td>
                      <td className="num">{fmtAmount(summary.expense[i])}</td>
                      <td
                        className={`num font-medium ${
                          summary.profit[i] < 0 ? "text-red-600" : "text-slate-900"
                        }`}
                      >
                        {fmtAmount(summary.profit[i])}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-semibold">
                    <td className="px-3 py-2">합계</td>
                    <td className="num px-3 py-2">{fmtAmount(totalRevenue)}</td>
                    <td className="num px-3 py-2">{fmtAmount(totalExpense)}</td>
                    <td className="num px-3 py-2">{fmtAmount(totalRevenue - totalExpense)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="최근 전표"
          actions={
            <Link href="/entries" className="btn-secondary btn-sm">
              전체 보기
            </Link>
          }
        >
          {recent.length === 0 ? (
            <EmptyState>등록된 전표가 없습니다.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th className="text-right">번호</th>
                    <th>일자</th>
                    <th>적요</th>
                    <th className="text-center">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="num">
                        <Link href={`/entries/${e.id}`} className="hover:underline">
                          {e.entry_no}
                        </Link>
                      </td>
                      <td className="font-mono text-xs">{fmtDate(e.entry_date)}</td>
                      <td>
                        <Link href={`/entries/${e.id}`} className="hover:underline">
                          {e.description || <span className="text-slate-400">(적요 없음)</span>}
                        </Link>
                      </td>
                      <td className="text-center">
                        <StatusBadge status={e.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
