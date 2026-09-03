import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ALLOCATION_BASIS_LABEL, type AllocationRule } from "@/lib/types";
import { RuleForm } from "./rule-form";
import { setDefaultRule, deleteRule } from "./actions";

export const metadata = { title: "배부기준" };

export default async function RulesPage({ searchParams }: PageProps<"/rules">) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  const [{ data: ruleData }, { data: ratioData }, { data: accountData }] = await Promise.all([
    supabase.from("allocation_rules").select("*").order("code"),
    supabase.from("allocation_ratios").select("rule_id, fiscal_year"),
    supabase.from("accounts").select("allocation_rule_id").not("allocation_rule_id", "is", null),
  ]);

  const rules = (ruleData ?? []) as AllocationRule[];

  const ratioCount = new Map<string, Set<number>>();
  for (const r of (ratioData ?? []) as { rule_id: string; fiscal_year: number }[]) {
    const set = ratioCount.get(r.rule_id) ?? new Set<number>();
    set.add(r.fiscal_year);
    ratioCount.set(r.rule_id, set);
  }

  const accountUse = new Map<string, number>();
  for (const a of (accountData ?? []) as { allocation_rule_id: string }[]) {
    accountUse.set(a.allocation_rule_id, (accountUse.get(a.allocation_rule_id) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        title="배부기준"
        description="공통비를 사업단위로 나누는 기준입니다. 기준값(인원수, 수익, 면적 등)을 입력하면 비율이 자동 계산됩니다."
      />

      {error && <Alert>{error}</Alert>}
      {rules.length > 0 && !rules.some((r) => r.is_default) && (
        <Alert kind="info">
          기본 배부기준이 지정되지 않았습니다. 계정에 배부기준이 없는 경우 배부가 실패합니다.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card title={`배부기준 ${rules.length}개`}>
          {rules.length === 0 ? (
            <EmptyState>등록된 배부기준이 없습니다.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>코드</th>
                    <th>명칭</th>
                    <th>기준</th>
                    <th className="text-center">기본</th>
                    <th className="text-right">적용계정</th>
                    <th className="text-right">비율등록</th>
                    <th className="text-right">관리</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id} className={r.is_active ? "" : "text-slate-400"}>
                      <td className="font-mono font-medium">{r.code}</td>
                      <td>
                        <Link href={`/rules/${r.id}`} className="font-medium hover:underline">
                          {r.name}
                        </Link>
                        {r.description && (
                          <div className="text-xs text-slate-500">{r.description}</div>
                        )}
                      </td>
                      <td>{ALLOCATION_BASIS_LABEL[r.basis]}</td>
                      <td className="text-center">
                        {r.is_default ? (
                          <span className="badge bg-emerald-100 text-emerald-800">기본</span>
                        ) : writable ? (
                          <form action={setDefaultRule}>
                            <input type="hidden" name="id" value={r.id} />
                            <SubmitButton className="btn-secondary btn-sm" pendingLabel="...">
                              기본 지정
                            </SubmitButton>
                          </form>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="num">{accountUse.get(r.id) ?? 0}</td>
                      <td className="num">{ratioCount.get(r.id)?.size ?? 0}</td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`/rules/${r.id}`} className="btn-secondary btn-sm">
                            비율
                          </Link>
                          {writable && !r.is_default && (
                            <form action={deleteRule}>
                              <input type="hidden" name="id" value={r.id} />
                              <SubmitButton
                                className="btn-danger btn-sm"
                                pendingLabel="..."
                                confirm={`배부기준 '${r.name}' 을 삭제하시겠습니까? 등록된 배부비율도 함께 삭제됩니다.`}
                              >
                                삭제
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {writable && <RuleForm />}
      </div>
    </>
  );
}
