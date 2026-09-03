import { NextResponse, type NextRequest } from "next/server";
import { requireProfile } from "@/lib/auth";
import { toCsv, periodLabel } from "@/lib/format";
import {
  loadReportScope,
  groupAccounts,
  reportSegments,
  sumColumns,
} from "@/lib/reports";
import { ACCOUNT_TYPE_LABEL } from "@/lib/types";

export async function GET(request: NextRequest) {
  await requireProfile();

  const params = request.nextUrl.searchParams;
  const scope = await loadReportScope({
    periodId: params.get("period") ?? undefined,
    cumulative: params.get("mode") === "cumulative",
  });

  if (!scope) return new NextResponse("회계기간이 없습니다.", { status: 404 });

  const segments = reportSegments(scope);
  const groups = groupAccounts(scope, ["revenue", "expense"], segments);

  const headers = ["구분", "그룹", "계정코드", "계정명", ...segments.map((s) => s.name), "합계"];
  const rows: (string | number)[][] = [];

  for (const g of groups) {
    for (const a of g.accounts) {
      rows.push([
        ACCOUNT_TYPE_LABEL[g.type],
        g.category,
        a.code,
        a.name,
        ...a.amounts,
        a.total,
      ]);
    }
  }

  const revenueRows = groups.filter((g) => g.type === "revenue").flatMap((g) => g.accounts);
  const expenseRows = groups.filter((g) => g.type === "expense").flatMap((g) => g.accounts);
  const revenueTotal = sumColumns(revenueRows, segments.length);
  const expenseTotal = sumColumns(expenseRows, segments.length);
  const profit = revenueTotal.map((v, i) => v - expenseTotal[i]);
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

  rows.push(["", "", "", "수익 합계", ...revenueTotal, sum(revenueTotal)]);
  rows.push(["", "", "", "비용 합계", ...expenseTotal, sum(expenseTotal)]);
  rows.push(["", "", "", "당기순이익", ...profit, sum(profit)]);

  const label = `${periodLabel(scope.period)}_${scope.cumulative ? "누계" : "당월"}`;
  const csv = toCsv(headers, rows);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`구분손익계산서_${label}.csv`)}`,
    },
  });
}
