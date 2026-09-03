"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireWriter } from "@/lib/auth";
import { toStr } from "@/lib/format";

export async function runAllocation(formData: FormData) {
  await requireWriter();
  const periodId = toStr(formData.get("period_id"));
  const supabase = await createClient();

  const { error } = await supabase.rpc("run_allocation", {
    p_period_id: periodId,
    p_note: toStr(formData.get("note")) || null,
  });

  revalidatePath("/allocation");
  revalidatePath("/entries");

  const base = `/allocation?period=${periodId}`;
  redirect(error ? `${base}&error=${encodeURIComponent(error.message)}` : `${base}&done=1`);
}

export async function reverseAllocation(formData: FormData) {
  await requireWriter();
  const periodId = toStr(formData.get("period_id"));
  const supabase = await createClient();

  const { error } = await supabase.rpc("reverse_allocation", {
    p_run_id: toStr(formData.get("run_id")),
  });

  revalidatePath("/allocation");
  revalidatePath("/entries");

  const base = `/allocation?period=${periodId}`;
  redirect(error ? `${base}&error=${encodeURIComponent(error.message)}` : `${base}&reversed=1`);
}
