import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Alert } from "@/components/ui";
import type { Account, FiscalPeriod, Segment } from "@/lib/types";
import { EntryForm } from "../../new/entry-form";
import type { EditableLine } from "../../line-editor";

export const metadata = { title: "전표 수정" };

export default async function EditEntryPage({ params }: PageProps<"/entries/[id]/edit">) {
  const { id } = await params;
  const profile = await requireProfile();
  if (!canWrite(profile)) {
    return (
      <>
        <PageHeader title="전표 수정" />
        <Alert>전표를 수정할 권한이 없습니다.</Alert>
      </>
    );
  }

  const supabase = await createClient();
  const { data: entry } = await supabase
    .from("journal_entries")
    .select("id, entry_date, period_id, description, status, source")
    .eq("id", id)
    .maybeSingle();

  if (!entry) notFound();
  if (entry.status !== "draft" || entry.source === "allocation") redirect(`/entries/${id}`);

  const [{ data: lineData }, { data: periodData }, { data: accountData }, { data: segmentData }] =
    await Promise.all([
      supabase
        .from("journal_lines")
        .select("line_no, account_id, segment_id, debit, credit, memo")
        .eq("entry_id", id)
        .order("line_no"),
      supabase
        .from("fiscal_periods")
        .select("*")
        .eq("status", "open")
        .order("fiscal_year", { ascending: false })
        .order("period_no", { ascending: false }),
      supabase.from("accounts").select("*").eq("is_active", true).order("code"),
      supabase.from("segments").select("*").eq("is_active", true).order("sort_order").order("code"),
    ]);

  const initialLines: EditableLine[] = (lineData ?? []).map((l, i) => ({
    key: `e${i}`,
    account_id: l.account_id,
    segment_id: l.segment_id,
    debit: Number(l.debit) ? String(l.debit) : "",
    credit: Number(l.credit) ? String(l.credit) : "",
    memo: l.memo ?? "",
  }));

  return (
    <>
      <PageHeader title={`전표 수정`} description="임시 상태의 수기 전표만 수정할 수 있습니다." />
      <EntryForm
        periods={(periodData ?? []) as FiscalPeriod[]}
        accounts={(accountData ?? []) as Account[]}
        segments={(segmentData ?? []) as Segment[]}
        entry={entry}
        initialLines={initialLines}
      />
    </>
  );
}
