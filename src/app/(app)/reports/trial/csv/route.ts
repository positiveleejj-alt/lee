import { NextResponse, type NextRequest } from "next/server";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toCsv, periodLabel } from "@/lib/format";
import { loadReportScope } from "@/lib/reports";
import { ACCOUNT_TYPE_LABEL, type SegmentBalanceRow } from "@/lib/types";

export async function GET(request: NextRequest) {
  await requireProfile();

  const params = request.nextUrl.searchParams;
  const cumulative = params.get("mode") === "cumulative";
  const segmentFilter = params.get("segment") ?? "";

  const scope = await loadReportScope({
    periodId: params.get("period") ?? undefined,
    cumulative,
  });
  if (!scope) return new NextResponse("회계기간이 없습니다.", { status: 404 });

  const supabase = await createClient();
  let q = supabase.from("v_segment_balances").select("*").eq("fiscal_year", scope.period.fiscal_year);
  q = cumulative ? q.lte("period_no", scope.period.period_no) : q.eq("period_no", scope.period.period_no);
  if (segmentFilter) q = q.eq("segment_id", segmentFilter);
  const { data } = await q;

  const byAccount = new Map<string, { debit: number; credit: number }>();
  for (const row of (data ?? []) as SegmentBalanceRow[]) {
    const cur = byAccount.get(row.account_id) ?? { debit: 0, credit: 0 };
    cur.debit += Number(row.debit);
    cur.credit += Number(row.credit);
    byAccount.set(row.account_id, cur);
  }

  const headers = ["계정코드", "계정명", "계정구분", "차변잔액", "차변합계", "대변합계", "대변잔액"];
  const rows: (string | number)[][] = [];
  let td = 0, ts = 0, cs = 0, cd = 0;

  for (const a of scope.accounts) {
    const t = byAccount.get(a.id);
    if (!t || (t.debit === 0 && t.credit === 0)) continue;
    const net = t.debit - t.credit;
    const debitBalance = net > 0 ? net : 0;
    const creditBalance = net < 0 ? -net : 0;
    td += debitBalance;
    ts += t.debit;
    cs += t.credit;
    cd += creditBalance;
    rows.push([a.code, a.name, ACCOUNT_TYPE_LABEL[a.type], debitBalance, t.debit, t.credit, creditBalance]);
  }
  rows.push(["", "합계", "", td, ts, cs, cd]);

  const segment = scope.segments.find((s) => s.id === segmentFilter);
  const label = `${periodLabel(scope.period)}_${cumulative ? "누계" : "당월"}${segment ? `_${segment.name}` : ""}`;

  return new NextResponse(toCsv(headers, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`합계잔액시산표_${label}.csv`)}`,
    },
  });
}
