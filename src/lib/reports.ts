import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  Account,
  AccountType,
  FiscalPeriod,
  Segment,
  SegmentBalanceRow,
} from "@/lib/types";

export interface ReportScope {
  periods: FiscalPeriod[];
  /** 선택된 회계기간 (누적 조회 시 종료 기간) */
  period: FiscalPeriod;
  /** 누적 조회 여부 (연초 ~ 선택 기간) */
  cumulative: boolean;
  segments: Segment[];
  accounts: Account[];
  /** account_id|segment_id -> 순액 (차변 - 대변) */
  net: Map<string, number>;
  /** 배부분만 별도 집계 */
  allocated: Map<string, number>;
}

export interface ReportOptions {
  periodId?: string;
  cumulative?: boolean;
  /** true 면 배부 전표를 제외한 직접 귀속분만 집계 */
  excludeAllocation?: boolean;
}

const key = (accountId: string, segmentId: string) => `${accountId}|${segmentId}`;

/**
 * 보고서 공통 데이터 로더.
 * 승인된 전표만 반영하는 v_segment_balances 뷰를 사용한다.
 */
export async function loadReportScope(options: ReportOptions = {}): Promise<ReportScope | null> {
  const supabase = await createClient();

  const [{ data: periodData }, { data: segmentData }, { data: accountData }] = await Promise.all([
    supabase
      .from("fiscal_periods")
      .select("*")
      .order("fiscal_year", { ascending: false })
      .order("period_no", { ascending: false }),
    supabase.from("segments").select("*").order("sort_order").order("code"),
    supabase.from("accounts").select("*").order("sort_order").order("code"),
  ]);

  const periods = (periodData ?? []) as FiscalPeriod[];
  if (periods.length === 0) return null;

  const period = periods.find((p) => p.id === options.periodId) ?? periods[0];
  const cumulative = options.cumulative ?? false;

  let query = supabase
    .from("v_segment_balances")
    .select("*")
    .eq("fiscal_year", period.fiscal_year);

  if (cumulative) query = query.lte("period_no", period.period_no);
  else query = query.eq("period_no", period.period_no);

  const { data: balanceData } = await query;

  const net = new Map<string, number>();
  const allocated = new Map<string, number>();

  for (const row of (balanceData ?? []) as SegmentBalanceRow[]) {
    if (options.excludeAllocation && row.source === "allocation") continue;
    const k = key(row.account_id, row.segment_id);
    const amount = Number(row.debit) - Number(row.credit);
    net.set(k, (net.get(k) ?? 0) + amount);
    if (row.source === "allocation") {
      allocated.set(k, (allocated.get(k) ?? 0) + amount);
    }
  }

  return {
    periods,
    period,
    cumulative,
    segments: (segmentData ?? []) as Segment[],
    accounts: (accountData ?? []) as Account[],
    net,
    allocated,
  };
}

/** 계정 잔액을 표시 부호로 변환 (수익·부채·자본은 대변이 양수) */
export function displayAmount(type: AccountType, net: number): number {
  return type === "revenue" || type === "liability" || type === "equity" ? -net : net;
}

export function getNet(scope: ReportScope, accountId: string, segmentId: string): number {
  return scope.net.get(key(accountId, segmentId)) ?? 0;
}

export function getAllocated(scope: ReportScope, accountId: string, segmentId: string): number {
  return scope.allocated.get(key(accountId, segmentId)) ?? 0;
}

/** 보고서에 표시할 단위 목록 (금액이 있는 단위 + 사업단위) */
export function reportSegments(scope: ReportScope): Segment[] {
  const used = new Set<string>();
  for (const k of scope.net.keys()) used.add(k.split("|")[1]);
  return scope.segments.filter((s) => (s.is_active && s.kind === "business") || used.has(s.id));
}

/** 계정구분별로 계정을 묶고 잔액이 있는 계정만 남긴다 */
export function groupAccounts(
  scope: ReportScope,
  types: AccountType[],
  segments: Segment[],
): { type: AccountType; category: string; accounts: (Account & { amounts: number[]; total: number })[] }[] {
  const groups: {
    type: AccountType;
    category: string;
    accounts: (Account & { amounts: number[]; total: number })[];
  }[] = [];

  for (const type of types) {
    const inType = scope.accounts.filter((a) => a.type === type);
    const byCategory = new Map<string, (Account & { amounts: number[]; total: number })[]>();

    for (const account of inType) {
      const amounts = segments.map((s) => displayAmount(type, getNet(scope, account.id, s.id)));
      const total = amounts.reduce((sum, v) => sum + v, 0);
      if (total === 0 && amounts.every((v) => v === 0)) continue;
      const category = account.category || "기타";
      byCategory.set(category, [...(byCategory.get(category) ?? []), { ...account, amounts, total }]);
    }

    for (const [category, accounts] of byCategory) {
      groups.push({ type, category, accounts });
    }
  }
  return groups;
}

export function sumColumns(
  rows: { amounts: number[] }[],
  columnCount: number,
): number[] {
  const out = new Array(columnCount).fill(0);
  for (const row of rows) {
    row.amounts.forEach((v, i) => {
      out[i] += v;
    });
  }
  return out;
}
