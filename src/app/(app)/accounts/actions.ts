"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireWriter } from "@/lib/auth";
import { toStr, toNumber } from "@/lib/format";
import type { AccountType } from "@/lib/types";

export type ActionState = { error?: string; message?: string } | undefined;

export async function saveAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await requireWriter();
    const supabase = await createClient();

    const id = toStr(formData.get("id"));
    const payload = {
      code: toStr(formData.get("code")),
      name: toStr(formData.get("name")),
      type: toStr(formData.get("type")) as AccountType,
      category: toStr(formData.get("category")) || null,
      allocation_rule_id: toStr(formData.get("allocation_rule_id")) || null,
      sort_order: toNumber(formData.get("sort_order")),
      is_active: formData.get("is_active") === "on",
    };

    if (!payload.code || !payload.name) return { error: "코드와 명칭은 필수입니다." };

    const { error } = id
      ? await supabase.from("accounts").update(payload).eq("id", id)
      : await supabase.from("accounts").insert(payload);

    if (error) {
      return { error: error.code === "23505" ? "이미 사용 중인 계정코드입니다." : error.message };
    }
    revalidatePath("/accounts");
    return { message: id ? "수정했습니다." : "등록했습니다." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "저장에 실패했습니다." };
  }
}

/** 계정별 배부기준을 목록에서 바로 변경 */
export async function updateAccountRule(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  await supabase
    .from("accounts")
    .update({ allocation_rule_id: toStr(formData.get("allocation_rule_id")) || null })
    .eq("id", toStr(formData.get("id")));
  revalidatePath("/accounts");
}

export async function deleteAccount(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  await supabase.from("accounts").delete().eq("id", toStr(formData.get("id")));
  revalidatePath("/accounts");
}
