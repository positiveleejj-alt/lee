"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireWriter } from "@/lib/auth";
import { toStr, toNumber } from "@/lib/format";
import type { AllocationBasis } from "@/lib/types";

export type RuleState = { error?: string; message?: string } | undefined;

export async function saveRule(_prev: RuleState, formData: FormData): Promise<RuleState> {
  try {
    await requireWriter();
    const supabase = await createClient();

    const isDefault = formData.get("is_default") === "on";
    const payload = {
      code: toStr(formData.get("code")).toUpperCase(),
      name: toStr(formData.get("name")),
      basis: toStr(formData.get("basis")) as AllocationBasis,
      description: toStr(formData.get("description")) || null,
      is_default: isDefault,
      is_active: formData.get("is_active") === "on",
    };
    if (!payload.code || !payload.name) return { error: "코드와 명칭은 필수입니다." };

    // 기본 배부기준은 하나만 유지 (부분 유니크 인덱스 위반 방지)
    if (isDefault) {
      await supabase.from("allocation_rules").update({ is_default: false }).eq("is_default", true);
    }

    const { error } = await supabase.from("allocation_rules").insert(payload);
    if (error) {
      return { error: error.code === "23505" ? "이미 사용 중인 코드입니다." : error.message };
    }
    revalidatePath("/rules");
    return { message: "등록했습니다." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "저장에 실패했습니다." };
  }
}

export async function setDefaultRule(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  await supabase.from("allocation_rules").update({ is_default: false }).eq("is_default", true);
  await supabase
    .from("allocation_rules")
    .update({ is_default: true })
    .eq("id", toStr(formData.get("id")));
  revalidatePath("/rules");
}

export async function deleteRule(formData: FormData) {
  await requireWriter();
  const supabase = await createClient();
  const id = toStr(formData.get("id"));
  const { error } = await supabase.from("allocation_rules").delete().eq("id", id);
  revalidatePath("/rules");
  if (error) redirect(`/rules?error=${encodeURIComponent(error.message)}`);
}

/** 배부기준의 연도별 기준값(driver) 일괄 저장 */
export async function saveRatios(_prev: RuleState, formData: FormData): Promise<RuleState> {
  try {
    await requireWriter();
    const supabase = await createClient();

    const ruleId = toStr(formData.get("rule_id"));
    const fiscalYear = toNumber(formData.get("fiscal_year"));
    if (!ruleId) return { error: "배부기준을 찾을 수 없습니다." };

    const rows: { rule_id: string; fiscal_year: number; segment_id: string; driver_value: number }[] =
      [];
    for (const key of formData.keys()) {
      const m = key.match(/^driver\[(.+)\]$/);
      if (!m) continue;
      rows.push({
        rule_id: ruleId,
        fiscal_year: fiscalYear,
        segment_id: m[1],
        driver_value: toNumber(formData.get(key)),
      });
    }
    if (rows.length === 0) return { error: "저장할 구분단위가 없습니다." };
    if (rows.every((r) => r.driver_value === 0)) {
      return { error: "기준값의 합계가 0입니다. 하나 이상의 단위에 값을 입력하세요." };
    }
    if (rows.some((r) => r.driver_value < 0)) {
      return { error: "기준값은 0 이상이어야 합니다." };
    }

    const { error } = await supabase
      .from("allocation_ratios")
      .upsert(rows, { onConflict: "rule_id,fiscal_year,segment_id" });

    if (error) return { error: error.message };
    revalidatePath(`/rules/${ruleId}`);
    return { message: "배부비율을 저장했습니다." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "저장에 실패했습니다." };
  }
}
