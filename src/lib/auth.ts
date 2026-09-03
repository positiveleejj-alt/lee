import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!data) {
    return {
      id: user.id,
      email: user.email ?? null,
      full_name: null,
      role: "viewer",
      created_at: user.created_at,
    };
  }
  return data as Profile;
});

export async function requireProfile(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return profile;
}

export async function requireWriter(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role === "viewer") {
    throw new Error("쓰기 권한이 없습니다. 관리자에게 권한을 요청하세요.");
  }
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role !== "admin") {
    throw new Error("관리자만 수행할 수 있습니다.");
  }
  return profile;
}

export function canWrite(profile: Profile | null | undefined) {
  return profile?.role === "admin" || profile?.role === "accountant";
}
