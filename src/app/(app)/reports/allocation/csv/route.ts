import { NextResponse, type NextRequest } from "next/server";
import { requireProfile } from "@/lib/auth";
import { toCsv, periodLabel } from "@/lib/format";
import { loadReportScope, getAllocated, reportSegments } from "@/lib/reports";

export async function GET(request: NextRequest) {
  await requireProfile();

  const params = request.nextUrl.searchParams;
  const cumulative = params.get("mode") === "cumulative";
  const scope = await loadReportScope({
    periodId: params.get("period") ?? undefined,
    cumulative,
  });
  if (!scope) return new NextResponse("회계기간이 없습니다.", { status: 404 });

  const segments = reportSegments(scope);
  const business = segments.filter((s) => s.kind === "business");
  const common = segments.filter((s) => s.kind === "common");

  const headers = ["계정코드", "계정명", "배부대상액", ...business.map((s) => s.name), "배부합계"];
  const rows: (string | number)[][] = [];
  const columnTotals = new Array(business.length).fill(0);

  for (const a of scope.accounts) {
    if (a.type !== "revenue" && a.type !== "expense") continue;
    const allocated = business.map((s) => getAllocated(scope, a.id, s.id));
    const fromCommon = common.reduce((sum, s) => sum + getAllocated(scope, a.id, s.id), 0);
    const total = allocated.reduce((s, v) => s + v, 0);
    if (total === 0 && fromCommon === 0) continue;
    allocated.forEach((v, i) => (columnTotals[i] += v));
    rows.push([a.code, a.name, -fromCommon, ...allocated, total]);
  }

  const grand = columnTotals.reduce((s: number, v: number) => s + v, 0);
  rows.push(["", "합계", -grand, ...columnTotals, grand]);

  const label = `${periodLabel(scope.period)}_${cumulative ? "누계" : "당월"}`;
  return new NextResponse(toCsv(headers, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`배부명세서_${label}.csv`)}`,
    },
  });
}
