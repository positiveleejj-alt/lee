import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, Alert, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { fmtAmount, fmtDate, fmtDateTime, periodLabel } from "@/lib/format";
import { ENTRY_SOURCE_LABEL } from "@/lib/types";
import { postEntry, unpostEntry, deleteEntry } from "../actions";

export const metadata = { title: "전표 상세" };

interface DetailLine {
  id: string;
  line_no: number;
  debit: number;
  credit: number;
  memo: string | null;
  accounts: { code: string; name: string } | null;
  segments: { code: string; name: string; kind: string } | null;
}

export default async function EntryDetailPage({ params, searchParams }: PageProps<"/entries/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  const { data: entry } = await supabase
    .from("journal_entries")
    .select("*, fiscal_periods(fiscal_year, period_no, status)")
    .eq("id", id)
    .maybeSingle();

  if (!entry) notFound();

  const { data: lineData } = await supabase
    .from("journal_lines")
    .select("id, line_no, debit, credit, memo, accounts(code, name), segments(code, name, kind)")
    .eq("entry_id", id)
    .order("line_no");

  const lines = (lineData ?? []) as unknown as DetailLine[];
  const totalDebit = lines.reduce((s, l) => s + Number(l.debit), 0);
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit), 0);
  const balanced = totalDebit === totalCredit && totalDebit > 0;

  const period = entry.fiscal_periods as {
    fiscal_year: number;
    period_no: number;
    status: string;
  } | null;
  const periodClosed = period?.status === "closed";
  const isAllocation = entry.source === "allocation";
  const editable = writable && entry.status === "draft" && !periodClosed && !isAllocation;

  return (
    <>
      <PageHeader
        title={`전표 ${entry.entry_no}`}
        description={entry.description ?? undefined}
        actions={
          <>
            <Link href="/entries" className="btn-secondary">목록</Link>
            {editable && (
              <Link href={`/entries/${id}/edit`} className="btn-secondary">수정</Link>
            )}
            {writable && entry.status === "draft" && !periodClosed && !isAllocation && (
              <form action={postEntry}>
                <input type="hidden" name="id" value={id} />
                <SubmitButton pendingLabel="승인 중...">승인</SubmitButton>
              </form>
            )}
            {writable && entry.status === "posted" && !periodClosed && !isAllocation && (
              <form action={unpostEntry}>
                <input type="hidden" name="id" value={id} />
                <SubmitButton
                  className="btn-secondary"
                  pendingLabel="처리 중..."
                  confirm="승인을 취소하시겠습니까? 보고서에서 제외됩니다."
                >
                  승인취소
                </SubmitButton>
              </form>
            )}
            {editable && (
              <form action={deleteEntry}>
                <input type="hidden" name="id" value={id} />
                <SubmitButton
                  className="btn-danger"
                  pendingLabel="삭제 중..."
                  confirm="이 전표를 삭제하시겠습니까?"
                >
                  삭제
                </SubmitButton>
              </form>
            )}
          </>
        }
      />

      {error && <Alert>{error}</Alert>}
      {periodClosed && <Alert kind="info">마감된 회계기간의 전표입니다. 수정하려면 마감을 해제하세요.</Alert>}
      {isAllocation && (
        <Alert kind="info">
          공통비 배부로 자동 생성된 전표입니다. 수정하려면 공통비 배부 화면에서 배부를 취소하세요.
        </Alert>
      )}
      {!balanced && lines.length > 0 && (
        <Alert>차변과 대변 합계가 일치하지 않습니다. 승인할 수 없습니다.</Alert>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-4">
        <Field label="전표일자" value={fmtDate(entry.entry_date)} />
        <Field label="회계기간" value={period ? periodLabel(period) : ""} />
        <Field label="유형" value={ENTRY_SOURCE_LABEL[entry.source as keyof typeof ENTRY_SOURCE_LABEL]} />
        <div className="card px-4 py-3">
          <div className="text-xs font-medium text-slate-500">상태</div>
          <div className="mt-1.5">
            <StatusBadge status={entry.status} />
            {entry.posted_at && (
              <span className="ml-2 text-xs text-slate-400">{fmtDateTime(entry.posted_at)}</span>
            )}
          </div>
        </div>
      </div>

      <Card title="분개">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-10 text-center">#</th>
                <th>계정과목</th>
                <th>구분단위</th>
                <th className="text-right">차변</th>
                <th className="text-right">대변</th>
                <th>적요</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td className="text-center text-xs text-slate-400">{l.line_no}</td>
                  <td>
                    <span className="font-mono text-xs text-slate-500">{l.accounts?.code}</span>{" "}
                    {l.accounts?.name}
                  </td>
                  <td>
                    <span className="font-mono text-xs text-slate-500">{l.segments?.code}</span>{" "}
                    {l.segments?.name}
                    {l.segments?.kind === "common" && (
                      <span className="ml-1.5 badge bg-violet-100 text-violet-800">공통</span>
                    )}
                  </td>
                  <td className="num">{Number(l.debit) ? fmtAmount(l.debit) : ""}</td>
                  <td className="num">{Number(l.credit) ? fmtAmount(l.credit) : ""}</td>
                  <td className="text-slate-500">{l.memo}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-semibold">
                <td colSpan={3} className="px-3 py-2 text-right text-xs text-slate-600">합계</td>
                <td className="num px-3 py-2">{fmtAmount(totalDebit)}</td>
                <td className="num px-3 py-2">{fmtAmount(totalCredit)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="card px-4 py-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}
