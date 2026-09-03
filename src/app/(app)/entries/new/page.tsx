import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Alert, Card, EmptyState } from "@/components/ui";
import type { Account, FiscalPeriod, Segment } from "@/lib/types";
import { EntryForm } from "./entry-form";

export const metadata = { title: "전표 입력" };

export default async function NewEntryPage() {
  const profile = await requireProfile();
  if (!canWrite(profile)) {
    return (
      <>
        <PageHeader title="전표 입력" />
        <Alert>전표를 입력할 권한이 없습니다. 관리자에게 회계담당 권한을 요청하세요.</Alert>
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: periodData }, { data: accountData }, { data: segmentData }] = await Promise.all([
    supabase
      .from("fiscal_periods")
      .select("*")
      .eq("status", "open")
      .order("fiscal_year", { ascending: false })
      .order("period_no", { ascending: false }),
    supabase.from("accounts").select("*").eq("is_active", true).order("code"),
    supabase.from("segments").select("*").eq("is_active", true).order("sort_order").order("code"),
  ]);

  const periods = (periodData ?? []) as FiscalPeriod[];
  const accounts = (accountData ?? []) as Account[];
  const segments = (segmentData ?? []) as Segment[];

  if (periods.length === 0 || accounts.length === 0 || segments.length === 0) {
    return (
      <>
        <PageHeader title="전표 입력" />
        <Card>
          <EmptyState>
            전표를 입력하려면 마감되지 않은 회계기간, 계정과목, 구분단위가 각각 하나 이상
            등록되어 있어야 합니다.
          </EmptyState>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="전표 입력"
        description="구분단위별로 분개를 입력합니다. 공통 단위에 입력한 수익·비용은 배부 대상이 됩니다."
      />
      <EntryForm periods={periods} accounts={accounts} segments={segments} />
    </>
  );
}
