"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signup } from "../actions";

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, undefined);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="full_name">이름</label>
        <input id="full_name" name="full_name" className="input" autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor="email">이메일</label>
        <input id="email" name="email" type="email" className="input" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">비밀번호 (8자 이상)</label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.message && <p className="text-sm text-emerald-700">{state.message}</p>}
      <p className="rounded bg-slate-50 p-2 text-xs text-slate-600">
        최초 가입자는 관리자 권한을 받습니다. 이후 가입자는 조회전용으로 생성되며 관리자가
        <span className="font-medium"> 설정 &gt; 사용자</span> 에서 권한을 부여합니다.
      </p>
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "가입 중..." : "회원가입"}
      </button>
      <p className="text-center text-xs text-slate-500">
        이미 계정이 있으신가요? <Link href="/login" className="underline">로그인</Link>
      </p>
    </form>
  );
}
