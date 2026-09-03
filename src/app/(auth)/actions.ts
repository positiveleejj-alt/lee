"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toStr } from "@/lib/format";

export type AuthState = { error?: string; message?: string } | undefined;

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = toStr(formData.get("email"));
  const password = toStr(formData.get("password"));
  const next = toStr(formData.get("next")) || "/dashboard";

  if (!email || !password) return { error: "이메일과 비밀번호를 입력하세요." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: "로그인에 실패했습니다. 이메일 또는 비밀번호를 확인하세요." };
  }
  redirect(next.startsWith("/") ? next : "/dashboard");
}

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = toStr(formData.get("email"));
  const password = toStr(formData.get("password"));
  const fullName = toStr(formData.get("full_name"));

  if (!email || !password) return { error: "이메일과 비밀번호를 입력하세요." };
  if (password.length < 8) return { error: "비밀번호는 8자 이상이어야 합니다." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) return { error: error.message };

  // 이메일 확인이 꺼져 있으면 세션이 바로 생성된다.
  if (data.session) redirect("/dashboard");
  return {
    message: "가입 요청이 완료되었습니다. 이메일 확인 후 로그인하세요. (Supabase 프로젝트에서 이메일 확인을 끈 경우 바로 로그인할 수 있습니다.)",
  };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
