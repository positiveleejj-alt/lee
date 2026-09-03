"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { toStr } from "@/lib/format";
import type { UserRole } from "@/lib/types";

export async function updateRole(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase
    .from("profiles")
    .update({ role: toStr(formData.get("role")) as UserRole })
    .eq("id", toStr(formData.get("user_id")));
  revalidatePath("/users");
}
