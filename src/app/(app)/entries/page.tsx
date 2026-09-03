import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState, StatusBadge } from "@/components/ui";
import { fmtAmount, fmtDate, periodLabel } from "@/lib/format";
import { ENTRY_SOURCE_LABEL, type FiscalPeriod, type JournalEntry } from "@/lib/types";

export const metadata = { title: "전표" };

interface EntryRow extends JournalEntry {
  fiscal_periods: { fiscal_year: number; period_no: number } | null;
}

export default async function EntriesPage({ searchParams }: PageProps<"/entries">) {
  const sp = await searchParams;
  const periodFilter = typeof sp.period === "string" ? sp.period : "";
  const statusFilter = typeof sp.status === "string" ? sp.status : "";

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  let query = supabase
    .from("journal_entries")
    .select("*, fiscal_periods(fiscal_year, period_no)")
    .order("entry_date", { ascending: false })
    .order("entry_no", { ascending: false })
    .limit(200);

  if (periodFilter) query = query.eq("period_id", periodFilter);
  if (statusFilter) query = query.eq("status", statusFilter);

  const [{ data: entryData }, { data: periodData }, { data: totalData }] = await Promise.all([
    query,
    supabase
      .from("fiscal_periods")
      .select("*")
      .order("fiscal_year", { ascending: false })
      .order("period_no", { ascending: false }),
    supabase.from("v_journal_entry_totals").select("*"),
  ]);

  const entries = (entryData ?? []) as EntryRow[];
  const periods = (periodData ?? []) as FiscalPeriod[];
  const totals = new Map(
    ((totalData ?? []) as { id: string; total_debit: number; line_count: number }[]).map((t) => [
      t.id,
      t,
    ]),
  );

  return (
    <>
      <PageHeader
        title="전표"
        description="최근 200건을 표시합니다. 승인된 전표만 보고서와 배부에 반영됩니다."
        actions={
          writable && (
            <>
              <Link href="/entries/import" className="btn-secondary">
                CSV 업로드
              </Link>
              <Link href="/entries/new" className="btn-primary">
                전표 입력
              </Link>
            </>
          )
        }
      />

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="period">회계기간</label>
          <select id="period" name="period" defaultValue={periodFilter} className="input w-40">
            <option value="">전체</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {periodLabel(p)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">상태</label>
          <select id="status" name="status" defaultValue={statusFilter} className="input w-32">
            <option value="">전체</option>
            <option value="draft">임시</option>
            <option value="posted">승인</option>
          </select>
        </div>
        <button type="submit" className="btn-secondary">조회</button>
      </form>

      <Card title={`전표 ${entries.length}건`}>
        {entries.length === 0 ? (
          <EmptyState>조회된 전표가 없습니다.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="text-right">전표번호</th>
                  <th>전표일자</th>
                  <th>회계기간</th>
                  <th>적요</th>
                  <th className="text-center">유형</th>
                  <th className="text-center">상태</th>
                  <th className="text-right">행수</th>
                  <th className="text-right">금액</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const t = totals.get(e.id);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="num">
                        <Link href={`/entries/${e.id}`} className="font-medium underline-offset-2 hover:underline">
                          {e.entry_no}
                        </Link>
                      </td>
                      <td className="font-mono text-xs">{fmtDate(e.entry_date)}</td>
                      <td className="text-xs text-slate-600">
                        {e.fiscal_periods ? periodLabel(e.fiscal_periods) : ""}
                      </td>
                      <td>
                        <Link href={`/entries/${e.id}`} className="hover:underline">
                          {e.description || <span className="text-slate-400">(적요 없음)</span>}
                        </Link>
                      </td>
                      <td className="text-center">
                        <span
                          className={`badge ${
                            e.source === "allocation"
                              ? "bg-violet-100 text-violet-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {ENTRY_SOURCE_LABEL[e.source]}
                        </span>
                      </td>
                      <td className="text-center">
                        <StatusBadge status={e.status} />
                      </td>
                      <td className="num text-slate-500">{t?.line_count ?? 0}</td>
                      <td className="num font-medium">{fmtAmount(t?.total_debit ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
