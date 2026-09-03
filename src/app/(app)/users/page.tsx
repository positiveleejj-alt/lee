import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { ROLE_LABEL, type Profile } from "@/lib/types";
import { RoleSelect } from "./role-select";

export const metadata = { title: "사용자" };

export default async function UsersPage() {
  const profile = await requireProfile();
  const isAdmin = profile.role === "admin";
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, created_at")
    .order("created_at");
  const users = (data ?? []) as Profile[];

  return (
    <>
      <PageHeader
        title="사용자"
        description="관리자는 모든 기능과 마감해제가 가능하고, 회계담당은 전표·배부·마감이 가능하며, 조회전용은 읽기만 가능합니다."
      />

      {!isAdmin && <Alert kind="info">권한 변경은 관리자만 가능합니다.</Alert>}

      <Card title={`사용자 ${users.length}명`}>
        {users.length === 0 ? (
          <EmptyState>등록된 사용자가 없습니다.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>이름</th>
                  <th>이메일</th>
                  <th>권한</th>
                  <th>가입일시</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="font-medium">
                      {u.full_name || "-"}
                      {u.id === profile.id && (
                        <span className="ml-1.5 badge bg-sky-100 text-sky-800">본인</span>
                      )}
                    </td>
                    <td className="text-slate-600">{u.email}</td>
                    <td>
                      {isAdmin ? (
                        <RoleSelect userId={u.id} value={u.role} />
                      ) : (
                        <span>{ROLE_LABEL[u.role]}</span>
                      )}
                    </td>
                    <td className="text-xs text-slate-500">{fmtDateTime(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
