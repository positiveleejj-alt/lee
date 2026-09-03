import { NextResponse, type NextRequest } from "next/server";
import { requireProfile } from "@/lib/auth";
import { toCsv, periodLabel } from "@/lib/format";
import { loadReportScope, groupAccounts, reportSegments, sumColumns } from "@/lib/reports";
import { ACCOUNT_TYPE_LABEL } from "@/lib/types";

export async function GET(request: NextRequest) {
  await requireProfile();

  const params = request.nextUrl.searchParams;
  const scope = await loadReportScope({
    periodId: params.get("period") ?? undefined,
    cumulative: params.get("mode") !== "month",
  });
  if (!scope) return new NextResponse("회계기간이 없습니다.", { status: 404 });

  const segments = reportSegments(scope);
  const groups = groupAccounts(scope, ["asset", "liability", "equity"], segments);

  const headers = ["구분", "그룹", "계정코드", "계정명", ...segments.map((s) => s.name), "합계"];
  const rows: (string | number)[][] = [];

  for (const g of groups) {
    for (const a of g.accounts) {
      rows.push([ACCOUNT_TYPE_LABEL[g.type], g.category, a.code, a.name, ...a.amounts, a.total]);
    }
  }

  const pick = (t: string) =>
    sumColumns(groups.filter((g) => g.type === t).flatMap((g) => g.accounts), segments.length);
  const revenue = sumColumns(
    groupAccounts(scope, ["revenue"], segments).flatMap((g) => g.accounts),
    segments.length,
  );
  const expense = sumColumns(
    groupAccounts(scope, ["expense"], segments).flatMap((g) => g.accounts),
    segments.length,
  );
  const profit = revenue.map((v, i) => v - expense[i]);
  const equity = pick("equity").map((v, i) => v + profit[i]);
  const liability = pick("liability");
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

  rows.push(["", "", "", "당기순이익", ...profit, sum(profit)]);
  rows.push(["", "", "", "자산 총계", ...pick("asset"), sum(pick("asset"))]);
  rows.push(["", "", "", "부채 총계", ...liability, sum(liability)]);
  rows.push(["", "", "", "자본 총계", ...equity, sum(equity)]);

  const label = `${periodLabel(scope.period)}_${scope.cumulative ? "누계" : "당월"}`;
  return new NextResponse(toCsv(headers, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`구분재무상태표_${label}.csv`)}`,
    },
  });
}
