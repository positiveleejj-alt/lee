"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireWriter } from "@/lib/auth";
import { toStr, toNumber } from "@/lib/format";

export type EntryState = { error?: string; message?: string } | undefined;

interface LineInput {
  account_id: string;
  segment_id: string;
  debit: number;
  credit: number;
  memo: string | null;
}

/** 폼에서 lines[i][field] 형태로 전송된 분개 라인을 파싱 */
function parseLines(formData: FormData): LineInput[] {
  const lines: LineInput[] = [];
  const indexes = new Set<string>();
  for (const key of formData.keys()) {
    const m = key.match(/^lines\[(\d+)\]/);
    if (m) indexes.add(m[1]);
  }
  for (const i of [...indexes].sort((a, b) => Number(a) - Number(b))) {
    const account_id = toStr(formData.get(`lines[${i}][account_id]`));
    const segment_id = toStr(formData.get(`lines[${i}][segment_id]`));
    const debit = toNumber(formData.get(`lines[${i}][debit]`));
    const credit = toNumber(formData.get(`lines[${i}][credit]`));
    if (!account_id || !segment_id) continue;
    if (debit === 0 && credit === 0) continue;
    lines.push({
      account_id,
      segment_id,
      debit,
      credit,
      memo: toStr(formData.get(`lines[${i}][memo]`)) || null,
    });
  }
  return lines;
}

function validate(lines: LineInput[]): string | null {
  if (lines.length === 0) return "분개 라인을 한 줄 이상 입력하세요.";
  for (const [i, l] of lines.entries()) {
    if (l.debit < 0 || l.credit < 0) return `${i + 1}행: 금액은 0 이상이어야 합니다.`;
    if (l.debit > 0 && l.credit > 0) return `${i + 1}행: 차변과 대변을 동시에 입력할 수 없습니다.`;
  }
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  if (debit !== credit) {
    return `차변 합계(${debit.toLocaleString("ko-KR")})와 대변 합계(${credit.toLocaleString("ko-KR")})가 일치하지 않습니다.`;
  }
  return null;
}

export async function createEntry(_prev: EntryState, formData: FormData): Promise<EntryState> {
  let newId: string;
  try {
    await requireWriter();
    const supabase = await createClient();

    const entry_date = toStr(formData.get("entry_date"));
    const period_id = toStr(formData.get("period_id"));
    const description = toStr(formData.get("description")) || null;
    const postNow = formData.get("post_now") === "on";

    if (!entry_date || !period_id) return { error: "전표일자와 회계기간을 선택하세요." };

    const lines = parseLines(formData);
    const invalid = validate(lines);
    if (invalid) return { error: invalid };

    const { data: entry, error: entryError } = await supabase
      .from("journal_entries")
      .insert({ entry_date, period_id, description, source: "manual", status: "draft" })
      .select("id")
      .single();

    if (entryError || !entry) return { error: entryError?.message ?? "전표 생성에 실패했습니다." };

    const { error: lineError } = await supabase.from("journal_lines").insert(
      lines.map((l, i) => ({ ...l, entry_id: entry.id, line_no: i + 1 })),
    );

    if (lineError) {
      await supabase.from("journal_entries").delete().eq("id", entry.id);
      return { error: lineError.message };
    }

    if (postNow) {
      const { error: postError } = await supabase.rpc("post_entry", { p_entry_id: entry.id });
      if (postError) {
        return { error: `전표는 저장했으나 승인에 실패했습니다: ${postError.message}` };
      }
    }
    newId = entry.id;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "저장에 실패했습니다." };
  }

  revalidatePath("/entries");
  redirect(`/entries/${newId}`);
}

export async function updateEntry(_prev: EntryState, formData: FormData): Promise<EntryState> {
  const id = toStr(formData.get("id"));
  try {
    await requireWriter();
    const supabase = await createClient();

    const entry_date = toStr(formData.get("entry_date"));
    const period_id = toStr(formData.get("period_id"));
    const description = toStr(formData.get("description")) || null;

    const lines = parseLines(formData);
    const invalid = validate(lines);
    if (invalid) return { error: invalid };

    const { error: updateError } = await supabase
      .from("journal_entries")
      .update({ entry_date, period_id, description })
      .eq("id", id);
    if (updateError) return { error: updateError.message };

    const { error: deleteError } = await supabase.from("journal_lines").delete().eq("entry_id", id);
    if (deleteError) return { error: deleteError.message };

    const { error: insertError } = await supabase.from("journal_lines").insert(
      lines.map((l, i) => ({ ...l, entry_id: id, line_no: i + 1 })),
    );
    if (insertError) return { error: insertError.message };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "저장에 실패했습니다." };
  }

  revalidatePath("/entries");
  revalidatePath(`/entries/${id}`);
  redirect(`/entries/${id}`);
}

export async function postEntry(formData: FormData) {
  await requireWriter();
  const id = toStr(formData.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("post_entry", { p_entry_id: id });
  revalidatePath("/entries");
  revalidatePath(`/entries/${id}`);
  if (error) redirect(`/entries/${id}?error=${encodeURIComponent(error.message)}`);
}

export async function unpostEntry(formData: FormData) {
  await requireWriter();
  const id = toStr(formData.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("unpost_entry", { p_entry_id: id });
  revalidatePath("/entries");
  revalidatePath(`/entries/${id}`);
  if (error) redirect(`/entries/${id}?error=${encodeURIComponent(error.message)}`);
}

export async function deleteEntry(formData: FormData) {
  await requireWriter();
  const id = toStr(formData.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.from("journal_entries").delete().eq("id", id);
  revalidatePath("/entries");
  if (error) redirect(`/entries/${id}?error=${encodeURIComponent(error.message)}`);
  redirect("/entries");
}
