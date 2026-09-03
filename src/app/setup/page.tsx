import { hasSupabaseEnv } from "@/lib/supabase/env";
import { redirect } from "next/navigation";

export const metadata = { title: "초기 설정" };

export default function SetupPage() {
  if (hasSupabaseEnv()) redirect("/dashboard");

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold text-slate-900">Supabase 연결 설정이 필요합니다</h1>
      <p className="mt-2 text-sm text-slate-600">
        아래 환경변수를 설정하면 시스템을 사용할 수 있습니다. 로컬은 <code>.env.local</code>,
        배포는 Vercel 프로젝트의 Environment Variables 에 등록하세요.
      </p>

      <ol className="mt-8 space-y-6 text-sm text-slate-700">
        <li>
          <p className="font-semibold text-slate-900">1. Supabase 프로젝트 생성</p>
          <p className="mt-1">
            supabase.com 에서 프로젝트를 만들고 Project Settings &gt; API Keys 에서 URL 과
            publishable(anon) 키를 확인합니다.
          </p>
        </li>
        <li>
          <p className="font-semibold text-slate-900">2. 스키마 적용</p>
          <p className="mt-1">
            SQL Editor 에서 저장소의 <code>supabase/migrations/0001_init.sql</code> 과
            <code> 0002_seed.sql</code> 을 차례로 실행합니다.
          </p>
        </li>
        <li>
          <p className="font-semibold text-slate-900">3. 환경변수 등록</p>
          <pre className="mt-2 overflow-x-auto rounded bg-slate-900 p-4 text-xs text-slate-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx`}
          </pre>
        </li>
        <li>
          <p className="font-semibold text-slate-900">4. 재배포 후 회원가입</p>
          <p className="mt-1">최초 가입 계정이 관리자 권한을 받습니다.</p>
        </li>
      </ol>
    </div>
  );
}
