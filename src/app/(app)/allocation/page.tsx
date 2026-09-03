import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, canWrite } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert, StatTile } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { fmtAmount, fmtDateTime, periodLabel } from "@/lib/format";
import type {
  Account,
  AllocationRatio,
  AllocationRule,
  AllocationRun,
  FiscalPeriod,
  Segment,
} from "@/lib/types";
import { runAllocation, reverseAllocation } from "./actions";

export const metadata = { title: "공통비 배부" };

export default async function AllocationPage({ searchParams }: PageProps<"/allocation">) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : "";
  const done = sp.done === "1";
  const reversed = sp.reversed === "1";

  const profile = await requireProfile();
  const writable = canWrite(profile);
  const supabase = await createClient();

  const { data: periodData } = await supabase
    .from("fiscal_periods")
    .select("*")
    .order("fiscal_year", { ascending: false })
    .order("period_no", { ascending: false });
  const periods = (periodData ?? []) as FiscalPeriod[];

  const selectedId =
    (typeof sp.period === "string" && sp.period) ||
    periods.find((p) => p.status === "open")?.id ||
    periods[0]?.id ||
    "";
  const period = periods.find((p) => p.id === selectedId);

  if (!period) {
    return (
      <>
        <PageHeader title="공통비 배부" />
        <Card>
          <EmptyState>회계기간을 먼저 등록하세요.</EmptyState>
        </Card>
      </>
    );
  }

  const [
    { data: segmentData },
    { data: accountData },
    { data: ruleData },
    { data: ratioData },
    { data: runData },
  ] = await Promise.all([
    supabase.from("segments").select("*").order("sort_order").order("code"),
    supabase.from("accounts").select("*"),
    supabase.from("allocation_rules").select("*"),
    supabase.from("allocation_ratios").select("*"),
    supabase
      .from("allocation_runs")
      .select("*")
      .eq("period_id", period.id)
      .order("run_at", { ascending: false }),
  ]);

  const segments = (segmentData ?? []) as Segment[];
  const accounts = (accountData ?? []) as Account[];
  const rules = (ruleData ?? []) as AllocationRule[];
  const ratios = (ratioData ?? []) as AllocationRatio[];
  const runs = (runData ?? []) as AllocationRun[];

  const segmentById = new Map(segments.map((s) => [s.id, s]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const defaultRule = rules.find((r) => r.is_default && r.is_active);
  const businessSegments = segments.filter((s) => s.kind === "business" && s.is_active);

  // 배부 대상 미리보기: 공통 단위에 집계된 승인 수익·비용
  const { data: balanceData } = await supabase
    .from("v_segment_balances")
    .select("*")
    .eq("period_id", period.id)
    .neq("source", "allocation");

  const pending = new Map<string, { accountId: string; segmentId: string; net: number }>();
  for (const b of (balanceData ?? []) as {
    account_id: string;
    segment_id: string;
    debit: number;
    credit: number;
  }[]) {
    const seg = segmentById.get(b.segment_id);
    const acct = accountById.get(b.account_id);
    if (seg?.kind !== "common") continue;
    if (acct?.type !== "revenue" && acct?.type !== "expense") continue;
    const key = `${b.account_id}|${b.segment_id}`;
    const prev = pending.get(key);
    const net = Number(b.debit) - Number(b.credit);
    pending.set(key, {
      accountId: b.account_id,
      segmentId: b.segment_id,
      net: (prev?.net ?? 0) + net,
    });
  }
  const targets = [...pending.values()].filter((t) => t.net !== 0);
  const totalTarget = targets.reduce((s, t) => s + Math.abs(t.net), 0);

  // 각 대상 계정의 배부기준 유효성 확인
  function resolveRule(accountId: string) {
    const acct = accountById.get(accountId);
    const rule = acct?.allocation_rule_id ? ruleById.get(acct.allocation_rule_id) : defaultRule;
    if (!rule) return { rule: null, drivers: [], total: 0 };
    let list = ratios.filter(
      (r) =>
        r.rule_id === rule.id &&
        r.fiscal_year === period!.fiscal_year &&
        businessSegments.some((s) => s.id === r.segment_id),
    );
    let total = list.reduce((s, r) => s + Number(r.driver_value), 0);
    if (total === 0) {
      list = ratios.filter(
        (r) =>
          r.rule_id === rule.id &&
          r.fiscal_year === 0 &&
          businessSegments.some((s) => s.id === r.segment_id),
      );
      total = list.reduce((s, r) => s + Number(r.driver_value), 0);
    }
    return { rule, drivers: list, total };
  }

  const blocking: string[] = [];
  for (const t of targets) {
    const acct = accountById.get(t.accountId);
    const { rule, total } = resolveRule(t.accountId);
    if (!rule) blocking.push(`[${acct?.code}] ${acct?.name}: 적용할 배부기준이 없습니다.`);
    else if (total === 0)
      blocking.push(`[${acct?.code}] ${acct?.name}: '${rule.name}' 에 배부비율이 없습니다.`);
  }

  const activeRun = runs.find((r) => r.status === "completed");
  const closed = period.status === "closed";
  const canRun = writable && !closed && targets.length > 0 && blocking.length === 0;

  return (
    <>
      <PageHeader
        title="공통비 배부"
        description="공통 단위에 집계된 승인 전표의 수익·비용을 배부기준에 따라 사업단위로 나눕니다."
      />

      {error && <Alert>{error}</Alert>}
      {done && <Alert kind="success">배부를 실행했습니다. 배부 전표가 승인 상태로 생성되었습니다.</Alert>}
      {reversed && <Alert kind="success">배부를 취소하고 배부 전표를 삭제했습니다.</Alert>}

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="period">회계기간</label>
          <select
            id="period"
            name="period"
            defaultValue={period.id}
            className="input w-44"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {periodLabel(p)} {p.status === "closed" ? "(마감)" : ""}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-secondary">조회</button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="배부 대상 금액" value={fmtAmount(totalTarget)} sub={`${targets.length}개 계정`} />
        <StatTile
          label="배부 상태"
          value={activeRun ? "배부 완료" : "미배부"}
          sub={activeRun ? fmtDateTime(activeRun.run_at) : "아직 실행되지 않았습니다"}
        />
        <StatTile
          label="회계기간"
          value={periodLabel(period)}
          sub={closed ? "마감됨" : "진행중"}
        />
      </div>

      {closed && <Alert kind="info">마감된 회계기간입니다. 배부를 실행하려면 마감을 해제하세요.</Alert>}
      {blocking.length > 0 && (
        <Alert>
          <p className="font-medium">아래 문제를 해결해야 배부할 수 있습니다.</p>
          <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-xs">
            {blocking.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs">
            <Link href="/rules" className="underline">배부기준</Link> 또는{" "}
            <Link href="/accounts" className="underline">계정과목</Link> 에서 설정하세요.
          </p>
        </Alert>
      )}

      <Card
        title="배부 대상 및 예상 배부액"
        className="mb-6"
        actions={
          writable && (
            <form action={runAllocation} className="flex items-center gap-2">
              <input type="hidden" name="period_id" value={period.id} />
              <input name="note" className="input w-52 py-1 text-xs" placeholder="비고 (선택)" />
              <SubmitButton
                pendingLabel="배부 중..."
                confirm={
                  activeRun
                    ? "기존 배부를 취소하고 다시 실행합니다. 계속하시겠습니까?"
                    : `${periodLabel(period)} 공통비를 배부하시겠습니까?`
                }
              >
                {activeRun ? "재배부" : "배부 실행"}
              </SubmitButton>
            </form>
          )
        }
      >
        {targets.length === 0 ? (
          <EmptyState>
            배부할 공통비가 없습니다. 공통 단위로 승인된 수익·비용 전표가 있어야 합니다.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>계정과목</th>
                  <th>공통단위</th>
                  <th>배부기준</th>
                  <th className="text-right">배부대상액</th>
                  {businessSegments.map((s) => (
                    <th key={s.id} className="text-right">{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {targets.map((t) => {
                  const acct = accountById.get(t.accountId);
                  const seg = segmentById.get(t.segmentId);
                  const { rule, drivers, total } = resolveRule(t.accountId);
                  let remaining = t.net;
                  const sorted = [...drivers]
                    .filter((d) => Number(d.driver_value) > 0)
                    .sort((a, b) => Number(b.driver_value) - Number(a.driver_value));
                  const alloc = new Map<string, number>();
                  sorted.forEach((d, i) => {
                    const amount =
                      i === sorted.length - 1
                        ? remaining
                        : Math.round((t.net * Number(d.driver_value)) / total);
                    remaining -= amount;
                    alloc.set(d.segment_id, amount);
                  });

                  return (
                    <tr key={`${t.accountId}|${t.segmentId}`}>
                      <td>
                        <span className="font-mono text-xs text-slate-500">{acct?.code}</span>{" "}
                        {acct?.name}
                      </td>
                      <td className="text-xs text-slate-600">{seg?.name}</td>
                      <td className="text-xs">
                        {rule ? (
                          <Link href={`/rules/${rule.id}`} className="hover:underline">
                            {rule.name}
                          </Link>
                        ) : (
                          <span className="text-red-600">미설정</span>
                        )}
                      </td>
                      <td className="num font-medium">{fmtAmount(t.net)}</td>
                      {businessSegments.map((s) => (
                        <td key={s.id} className="num text-slate-600">
                          {alloc.has(s.id) ? fmtAmount(alloc.get(s.id)!) : "-"}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!canRun && writable && targets.length > 0 && blocking.length === 0 && closed && (
          <p className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
            마감된 기간은 배부할 수 없습니다.
          </p>
        )}
      </Card>

      <Card title="배부 이력">
        {runs.length === 0 ? (
          <EmptyState>배부 이력이 없습니다.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>실행일시</th>
                  <th className="text-center">상태</th>
                  <th className="text-right">계정수</th>
                  <th className="text-right">분개행</th>
                  <th className="text-right">배부금액</th>
                  <th>비고</th>
                  <th className="text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td className="text-xs">{fmtDateTime(run.run_at)}</td>
                    <td className="text-center">
                      <span
                        className={`badge ${
                          run.status === "completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {run.status === "completed" ? "배부완료" : "취소됨"}
                      </span>
                    </td>
                    <td className="num">{run.summary?.account_count ?? "-"}</td>
                    <td className="num">{run.summary?.line_count ?? "-"}</td>
                    <td className="num">{fmtAmount(run.summary?.total_amount ?? 0)}</td>
                    <td className="text-xs text-slate-500">{run.note}</td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {run.entry_id && (
                          <Link href={`/entries/${run.entry_id}`} className="btn-secondary btn-sm">
                            전표
                          </Link>
                        )}
                        {writable && run.status === "completed" && !closed && (
                          <form action={reverseAllocation}>
                            <input type="hidden" name="run_id" value={run.id} />
                            <input type="hidden" name="period_id" value={period.id} />
                            <SubmitButton
                              className="btn-danger btn-sm"
                              pendingLabel="취소 중..."
                              confirm="배부를 취소하고 배부 전표를 삭제하시겠습니까?"
                            >
                              배부취소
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
    </>
  );
}
