export type UserRole = "admin" | "accountant" | "viewer";
export type SegmentKind = "business" | "common";
export type AccountType = "asset" | "liability" | "equity" | "revenue" | "expense";
export type PeriodStatus = "open" | "closed";
export type EntryStatus = "draft" | "posted";
export type EntrySource = "manual" | "import" | "allocation";
export type AllocationBasis =
  | "headcount"
  | "revenue"
  | "asset"
  | "direct_cost"
  | "area"
  | "manual";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  created_at: string;
}

export interface Segment {
  id: string;
  code: string;
  name: string;
  kind: SegmentKind;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface FiscalPeriod {
  id: string;
  fiscal_year: number;
  period_no: number;
  start_date: string;
  end_date: string;
  status: PeriodStatus;
  closed_at: string | null;
}

export interface AllocationRule {
  id: string;
  code: string;
  name: string;
  basis: AllocationBasis;
  description: string | null;
  is_default: boolean;
  is_active: boolean;
}

export interface AllocationRatio {
  id: string;
  rule_id: string;
  fiscal_year: number;
  segment_id: string;
  driver_value: number;
  note: string | null;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  category: string | null;
  allocation_rule_id: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface JournalEntry {
  id: string;
  entry_no: number;
  entry_date: string;
  period_id: string;
  description: string | null;
  source: EntrySource;
  status: EntryStatus;
  allocation_run_id: string | null;
  created_by: string | null;
  posted_at: string | null;
  created_at: string;
}

export interface JournalLine {
  id: string;
  entry_id: string;
  line_no: number;
  account_id: string;
  segment_id: string;
  debit: number;
  credit: number;
  memo: string | null;
}

export interface AllocationRun {
  id: string;
  period_id: string;
  run_at: string;
  run_by: string | null;
  status: "completed" | "reversed";
  reversed_at: string | null;
  note: string | null;
  summary: {
    account_count?: number;
    line_count?: number;
    total_amount?: number;
  };
  entry_id: string | null;
}

export interface SegmentBalanceRow {
  period_id: string;
  fiscal_year: number;
  period_no: number;
  segment_id: string;
  account_id: string;
  source: EntrySource;
  debit: number;
  credit: number;
}

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "관리자",
  accountant: "회계담당",
  viewer: "조회전용",
};

export const SEGMENT_KIND_LABEL: Record<SegmentKind, string> = {
  business: "사업단위",
  common: "공통",
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  asset: "자산",
  liability: "부채",
  equity: "자본",
  revenue: "수익",
  expense: "비용",
};

export const ENTRY_STATUS_LABEL: Record<EntryStatus, string> = {
  draft: "임시",
  posted: "승인",
};

export const ENTRY_SOURCE_LABEL: Record<EntrySource, string> = {
  manual: "수기",
  import: "업로드",
  allocation: "배부",
};

export const ALLOCATION_BASIS_LABEL: Record<AllocationBasis, string> = {
  headcount: "인원수",
  revenue: "수익",
  asset: "자산",
  direct_cost: "직접비",
  area: "면적",
  manual: "수동비율",
};
