import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Alert } from "@/components/ui";
import type { FiscalPeriod } from "@/lib/types";
import { ImportForm } from "./import-form";

export const metadata = { title: "전표 CSV 업로드" };

export default async function ImportPage() {
  const profile = await requireProfile();
  if (!canWrite(profile)) {
    return (
      <>
        <PageHeader title="전표 CSV 업로드" />
        <Alert>업로드 권한이 없습니다.</Alert>
      </>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("fiscal_periods")
    .select("*")
    .eq("status", "open")
    .order("fiscal_year", { ascending: false })
    .order("period_no", { ascending: false });

  return (
    <>
      <PageHeader
        title="전표 CSV 업로드"
        description="회계시스템에서 내려받은 분개 데이터를 구분단위와 함께 일괄 등록합니다."
      />
      <ImportForm periods={(data ?? []) as FiscalPeriod[]} />
    </>
  );
}
