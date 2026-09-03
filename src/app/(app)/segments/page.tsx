import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState } from "@/components/ui";
import { SEGMENT_KIND_LABEL, type Segment } from "@/lib/types";
import { SegmentForm } from "./segment-form";
import { deleteSegment } from "./actions";

export const metadata = { title: "구분단위" };

export default async function SegmentsPage() {
  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  const { data } = await supabase
    .from("segments")
    .select("*")
    .order("sort_order")
    .order("code");
  const segments = (data ?? []) as Segment[];

  return (
    <>
      <PageHeader
        title="구분단위"
        description="구분회계를 적용할 사업단위와 공통비 집계 단위를 관리합니다. 공통 단위에 집계된 수익·비용이 배부 대상입니다."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card title={`등록된 구분단위 ${segments.length}개`}>
          {segments.length === 0 ? (
            <EmptyState>등록된 구분단위가 없습니다.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>코드</th>
                    <th>명칭</th>
                    <th>구분</th>
                    <th>설명</th>
                    <th className="text-center">정렬</th>
                    <th className="text-center">사용</th>
                    {writable && <th className="text-right">관리</th>}
                  </tr>
                </thead>
                <tbody>
                  {segments.map((s) => (
                    <tr key={s.id} className={s.is_active ? "" : "text-slate-400"}>
                      <td className="font-mono font-medium">{s.code}</td>
                      <td>{s.name}</td>
                      <td>
                        <span
                          className={`badge ${
                            s.kind === "common"
                              ? "bg-violet-100 text-violet-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {SEGMENT_KIND_LABEL[s.kind]}
                        </span>
                      </td>
                      <td className="text-slate-500">{s.description}</td>
                      <td className="num">{s.sort_order}</td>
                      <td className="text-center">{s.is_active ? "○" : "-"}</td>
                      {writable && (
                        <td className="text-right">
                          <form action={deleteSegment}>
                            <input type="hidden" name="id" value={s.id} />
                            <button type="submit" className="btn-danger btn-sm">
                              삭제
                            </button>
                          </form>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {writable && <SegmentForm />}
      </div>
    </>
  );
}
