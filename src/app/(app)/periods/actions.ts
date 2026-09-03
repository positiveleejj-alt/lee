"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireWriter, requireAdmin } from "@/lib/auth";
import { toStr, toNumber } from "@/lib/format";

/** RPC 오류 메시지를 쿼리스트링으로 넘겨 화면에 표시 */
function backWithError(message: string): never {
  redirect(`/periods?error=${encodeURIComponent(message)}`);
}

export async function closePeriod(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_period", {
    p_period_id: toStr(formData.get("period_id")),
  });
  revalidatePath("/periods");
  if (error) backWithError(error.message);
}

export async function reopenPeriod(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_period", {
    p_period_id: toStr(formData.get("period_id")),
  });
  revalidatePath("/periods");
  if (error) backWithError(error.message);
}

export async function createYear(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  const year = toNumber(formData.get("fiscal_year"));
  if (!year || year < 1900 || year > 2999) {
    backWithError("연도를 올바르게 입력하세요.");
  }

  const rows = Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const start = new Date(Date.UTC(year, i, 1));
    const end = new Date(Date.UTC(year, month, 0));
    return {
      fiscal_year: year,
      period_no: month,
      start_date: start.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
    };
  });

  const { error } = await supabase
    .from("fiscal_periods")
    .upsert(rows, { onConflict: "fiscal_year,period_no", ignoreDuplicates: true });

  revalidatePath("/periods");
  if (error) backWithError(error.message);
}
