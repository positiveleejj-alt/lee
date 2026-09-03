"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireWriter } from "@/lib/auth";
import { toStr, toNumber } from "@/lib/format";
import type { SegmentKind } from "@/lib/types";

export type ActionState = { error?: string; message?: string } | undefined;

export async function saveSegment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await requireWriter();
    const supabase = await createClient();

    const id = toStr(formData.get("id"));
    const payload = {
      code: toStr(formData.get("code")).toUpperCase(),
      name: toStr(formData.get("name")),
      kind: toStr(formData.get("kind")) as SegmentKind,
      description: toStr(formData.get("description")) || null,
      sort_order: toNumber(formData.get("sort_order")),
      is_active: formData.get("is_active") === "on",
    };

    if (!payload.code || !payload.name) return { error: "코드와 명칭은 필수입니다." };

    const { error } = id
      ? await supabase.from("segments").update(payload).eq("id", id)
      : await supabase.from("segments").insert(payload);

    if (error) {
      return {
        error: error.code === "23505" ? "이미 사용 중인 코드입니다." : error.message,
      };
    }
    revalidatePath("/segments");
    return { message: id ? "수정했습니다." : "등록했습니다." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "저장에 실패했습니다." };
  }
}

export async function deleteSegment(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  await supabase.from("segments").delete().eq("id", toStr(formData.get("id")));
  revalidatePath("/segments");
}
