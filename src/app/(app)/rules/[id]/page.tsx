import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, Alert } from "@/components/ui";
import { ALLOCATION_BASIS_LABEL, type AllocationRatio, type AllocationRule, type Segment } from "@/lib/types";
import { RatioEditor } from "./ratio-editor";

export const metadata = { title: "배부비율" };

export default async function RuleDetailPage({ params, searchParams }: PageProps<"/rules/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const yearParam = typeof sp.year === "string" ? Number(sp.year) : 0;
  const fiscalYear = Number.isFinite(yearParam) ? yearParam : 0;

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  const { data: rule } = await supabase
    .from("allocation_rules")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!rule) notFound();

  const [{ data: segmentData }, { data: ratioData }, { data: allRatios }] = await Promise.all([
    supabase
      .from("segments")
      .select("*")
      .eq("kind", "business")
      .eq("is_active", true)
      .order("sort_order")
      .order("code"),
    supabase.from("allocation_ratios").select("*").eq("rule_id", id).eq("fiscal_year", fiscalYear),
    supabase.from("allocation_ratios").select("fiscal_year").eq("rule_id", id),
  ]);

  const segments = (segmentData ?? []) as Segment[];
  const ratios = (ratioData ?? []) as AllocationRatio[];
  const years = [...new Set([0, ...((allRatios ?? []) as { fiscal_year: number }[]).map((r) => r.fiscal_year)])].sort();

  const r = rule as AllocationRule;

  return (
    <>
      <PageHeader
        title={`${r.name} 배부비율`}
        description={`${ALLOCATION_BASIS_LABEL[r.basis]} 기준. 기준값을 입력하면 합계 대비 비율로 배부됩니다.`}
        actions={<Link href="/rules" className="btn-secondary">배부기준 목록</Link>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">적용연도</span>
        {years.map((y) => (
          <Link
            key={y}
            href={`/rules/${id}?year=${y}`}
            className={`rounded-md px-2.5 py-1 text-sm ${
              y === fiscalYear
                ? "bg-slate-900 font-medium text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {y === 0 ? "기본 (전 연도)" : `${y}년`}
          </Link>
        ))}
        <form className="flex items-center gap-1">
          <input
            name="year"
            type="number"
            className="input w-24 py-1 text-xs"
            placeholder="연도 추가"
          />
          <button type="submit" className="btn-secondary btn-sm">이동</button>
        </form>
      </div>

      <Alert kind="info">
        연도별 비율이 등록되어 있으면 그 값을, 없으면 <strong>기본 (전 연도)</strong> 비율을
        사용합니다. 배부는 사업단위에만 적용되며 공통 단위는 목록에 표시되지 않습니다.
      </Alert>

      {segments.length === 0 ? (
        <Card>
          <p className="px-4 py-10 text-center text-sm text-slate-400">
            사업단위가 없습니다. 먼저 구분단위를 등록하세요.
          </p>
        </Card>
      ) : (
        <RatioEditor
          ruleId={id}
          fiscalYear={fiscalYear}
          segments={segments}
          ratios={ratios}
          writable={writable}
        />
      )}
    </>
  );
}
