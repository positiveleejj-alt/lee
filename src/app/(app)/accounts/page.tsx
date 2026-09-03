import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState } from "@/components/ui";
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType, type AllocationRule } from "@/lib/types";
import { AccountForm } from "./account-form";
import { AccountRuleSelect } from "./rule-select";
import { deleteAccount } from "./actions";

export const metadata = { title: "계정과목" };

const TYPE_ORDER: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];

export default async function AccountsPage({ searchParams }: PageProps<"/accounts">) {
  const sp = await searchParams;
  const typeFilter = typeof sp.type === "string" ? sp.type : "";

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  let query = supabase.from("accounts").select("*").order("sort_order").order("code");
  if (typeFilter) query = query.eq("type", typeFilter);

  const [{ data: accountData }, { data: ruleData }] = await Promise.all([
    query,
    supabase.from("allocation_rules").select("*").eq("is_active", true).order("code"),
  ]);

  const accounts = (accountData ?? []) as Account[];
  const rules = (ruleData ?? []) as AllocationRule[];
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const defaultRule = rules.find((r) => r.is_default);

  return (
    <>
      <PageHeader
        title="계정과목"
        description="계정별 배부기준을 지정하면 공통비 배부 시 해당 기준이 적용됩니다. 미지정 계정은 기본 배부기준을 따릅니다."
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        <FilterLink label="전체" href="/accounts" active={!typeFilter} />
        {TYPE_ORDER.map((t) => (
          <FilterLink
            key={t}
            label={ACCOUNT_TYPE_LABEL[t]}
            href={`/accounts?type=${t}`}
            active={typeFilter === t}
          />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card title={`계정과목 ${accounts.length}개`}>
          {accounts.length === 0 ? (
            <EmptyState>등록된 계정과목이 없습니다.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>코드</th>
                    <th>계정명</th>
                    <th>구분</th>
                    <th>그룹</th>
                    <th>배부기준</th>
                    {writable && <th className="text-right">관리</th>}
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => {
                    const rule = a.allocation_rule_id ? ruleById.get(a.allocation_rule_id) : null;
                    const allocatable = a.type === "revenue" || a.type === "expense";
                    return (
                      <tr key={a.id} className={a.is_active ? "" : "text-slate-400"}>
                        <td className="font-mono font-medium">{a.code}</td>
                        <td>{a.name}</td>
                        <td>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                        <td className="text-slate-500">{a.category}</td>
                        <td>
                          {!allocatable ? (
                            <span className="text-xs text-slate-400">배부대상 아님</span>
                          ) : writable ? (
                            <AccountRuleSelect
                              accountId={a.id}
                              value={a.allocation_rule_id}
                              rules={rules}
                              defaultRuleName={defaultRule?.name}
                            />
                          ) : (
                            <span className="text-sm">
                              {rule?.name ?? `기본 (${defaultRule?.name ?? "미설정"})`}
                            </span>
                          )}
                        </td>
                        {writable && (
                          <td className="text-right">
                            <form action={deleteAccount}>
                              <input type="hidden" name="id" value={a.id} />
                              <button type="submit" className="btn-danger btn-sm">
                                삭제
                              </button>
                            </form>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {writable && <AccountForm rules={rules} />}
      </div>
    </>
  );
}

function FilterLink({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <a
      href={href}
      className={`rounded-md px-2.5 py-1 text-sm ${
        active ? "bg-slate-900 font-medium text-white" : "bg-white text-slate-700 hover:bg-slate-100"
      }`}
    >
      {label}
    </a>
  );
}
