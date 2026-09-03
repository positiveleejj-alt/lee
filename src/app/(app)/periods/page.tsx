import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState, StatusBadge, Alert } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { fmtDate, fmtDateTime, periodLabel } from "@/lib/format";
import type { FiscalPeriod } from "@/lib/types";
import { closePeriod, reopenPeriod, createYear } from "./actions";

export const metadata = { title: "회계기간 마감" };

export default async function PeriodsPage({ searchParams }: PageProps<"/periods">) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const isAdmin = profile.role === "admin";
  const supabase = await createClient();

  const { data: periodData } = await supabase
    .from("fiscal_periods")
    .select("*")
    .order("fiscal_year", { ascending: false })
    .order("period_no");
  const periods = (periodData ?? []) as FiscalPeriod[];

  // 기간별 전표 건수
  const { data: entryData } = await supabase.from("journal_entries").select("period_id, status");
  const counts = new Map<string, { draft: number; posted: number }>();
  for (const e of (entryData ?? []) as { period_id: string; status: string }[]) {
    const c = counts.get(e.period_id) ?? { draft: 0, posted: 0 };
    if (e.status === "draft") c.draft += 1;
    else c.posted += 1;
    counts.set(e.period_id, c);
  }

  const byYear = new Map<number, FiscalPeriod[]>();
  for (const p of periods) {
    byYear.set(p.fiscal_year, [...(byYear.get(p.fiscal_year) ?? []), p]);
  }

  return (
    <>
      <PageHeader
        title="회계기간 마감"
        description="마감된 기간에는 전표 입력·수정·배부가 차단됩니다. 미승인 전표가 남아 있으면 마감할 수 없습니다."
        actions={
          writable && (
            <form action={createYear} className="flex items-center gap-2">
              <input
                name="fiscal_year"
                type="number"
                className="input w-28"
                placeholder="연도"
                defaultValue={new Date().getFullYear() + 1}
                required
              />
              <SubmitButton className="btn-secondary" pendingLabel="생성 중...">
                연간 기간 생성
              </SubmitButton>
            </form>
          )
        }
      />

      {error && <Alert>{error}</Alert>}

      {periods.length === 0 ? (
        <Card>
          <EmptyState>등록된 회계기간이 없습니다. 연도를 입력해 기간을 생성하세요.</EmptyState>
        </Card>
      ) : (
        <div className="space-y-6">
          {[...byYear.entries()].map(([year, list]) => (
            <Card key={year} title={`${year}년`}>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>회계기간</th>
                      <th>시작일</th>
                      <th>종료일</th>
                      <th className="text-center">상태</th>
                      <th className="text-right">임시전표</th>
                      <th className="text-right">승인전표</th>
                      <th>마감일시</th>
                      {writable && <th className="text-right">관리</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((p) => {
                      const c = counts.get(p.id) ?? { draft: 0, posted: 0 };
                      return (
                        <tr key={p.id}>
                          <td className="font-medium">{periodLabel(p)}</td>
                          <td className="font-mono text-xs">{fmtDate(p.start_date)}</td>
                          <td className="font-mono text-xs">{fmtDate(p.end_date)}</td>
                          <td className="text-center">
                            <StatusBadge status={p.status} />
                          </td>
                          <td className={`num ${c.draft > 0 ? "font-medium text-amber-700" : "text-slate-400"}`}>
                            {c.draft || "-"}
                          </td>
                          <td className="num">{c.posted || "-"}</td>
                          <td className="text-xs text-slate-500">{fmtDateTime(p.closed_at)}</td>
                          {writable && (
                            <td className="text-right">
                              {p.status === "open" ? (
                                <form action={closePeriod}>
                                  <input type="hidden" name="period_id" value={p.id} />
                                  <SubmitButton
                                    className="btn-secondary btn-sm"
                                    pendingLabel="마감 중..."
                                    confirm={`${periodLabel(p)}을 마감하시겠습니까?`}
                                  >
                                    마감
                                  </SubmitButton>
                                </form>
                              ) : isAdmin ? (
                                <form action={reopenPeriod}>
                                  <input type="hidden" name="period_id" value={p.id} />
                                  <SubmitButton
                                    className="btn-danger btn-sm"
                                    pendingLabel="해제 중..."
                                    confirm={`${periodLabel(p)} 마감을 해제하시겠습니까?`}
                                  >
                                    마감해제
                                  </SubmitButton>
                                </form>
                              ) : (
                                <span className="text-xs text-slate-400">관리자만 해제</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
