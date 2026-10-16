/** 수탁사업비 정리 — 입력·출력 타입 */

export type FileKind =
  | "raw" // ZRFIGL0058 수탁공사 입금/정산 처리 (전체 사업)
  | "reg" // ZRFIGL0057 모든 예산코드 보기 (등록된 예산관리센터)
  | "master" // ZRFIGL0057 기본정보 (담당본부)
  | "r142" // ZRCOCC0142 사업비 예산실적 조회
  | "r47" // ZRCOCC0047 세세항 기준 다운로드
  | "gl" // 선수수탁사업비(21119002) 원장
  | "deposit" // ZRFIGL0058 입금현황
  | "settle" // ZRFIGL0058 정산현황
  | "prior"; // 전기 결과 파일

export type Cell = string | number | boolean | Date | null;

/** 시스템로우데이터 한 행 */
export interface RawRow {
  settled: boolean;
  pin: string;
  wp: string;
  name: string;
  empNo: string;
  empName: string;
  cust: string;
  custName: string;
  taxType: string;
  kind: string;
  advance: number; // 선수수탁사업비(A)
  advanceVat: number; // 사업비예수부가세
  mgmtFee: number; // 사업관리비
  exec: number; // 집행실적공급가액(B)
  execVat: number; // 집행실적부가세
  execTotal: number; // 집행실적
  execAdj: number; // 실적조정
  execSplit: number; // 실적분리
  start: string;
  end: string;
}

export interface RegRow {
  pin: string;
  wp: string;
  cust: string;
  budgetType: string;
  center: string;
  desc: string;
  regDate: string;
  regUser: string;
}

export interface MasterRow {
  wp: string;
  cust: string;
  dept: string;
}

export interface R142Row {
  itemCode: string; // 세목코드
  center: string;
  centerDesc: string;
  dept: string;
  confirmed: number;
  assigned: number; // 배정예산(A)
  committed: number;
  exec: number; // 집행실적(C)
  balance: number;
}

export interface R47Row {
  hang: string;
  seHang: string;
  seseHang: string; // "기타수탁사업[576]"
  assigned: number;
  committed: number;
  exec: number; // 집행실적(C)
}

export interface GlRow {
  docNo: string;
  busArea: string;
  docType: string;
  postDate: string;
  postKey: string;
  amount: number;
  clearingDoc: string;
  text: string;
  cust: string;
  user: string;
  commitment: string; // 약정항목 (앞자리 0 제거)
}

export interface DepositRow {
  pin: string;
  wp: string;
  seq: string;
  docNo: string;
  fiscalYear: string;
  postDate: string;
  amount: number; // 입금액
  advance: number; // 선수수탁사업비 (부가세 포함)
  mgmtFee: number;
  procDate: string;
}

export interface SettleRow {
  pin: string;
  wp: string;
  docNo: string;
  postDate: string;
  advance: number;
  advanceVat: number;
  mgmtFee: number;
  exec: number;
  execVat: number;
  execTotal: number;
  remain: number;
  execAdj: number;
  interest: number;
  settleAmount: number;
}

/** 정리용 시트 금액 열 (기존 엑셀 열 문자 그대로) */
export type AmountCol =
  | "L" | "M" | "N" | "O" | "P" | "Q" | "R" | "S" | "T" | "U"
  | "V" | "W" | "X" | "Y" | "Z" | "AA" | "AB" | "AC";

export const AMOUNT_COLS: AmountCol[] = [
  "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U",
  "V", "W", "X", "Y", "Z", "AA", "AB", "AC",
];

/** 수기로 조정할 수 있는 열 */
export type AdjustableCol = "L" | "M" | "N" | "O" | "P" | "Q" | "R" | "T" | "U" | "W" | "X";

export const ADJUSTABLE_LABEL: Record<AdjustableCol, string> = {
  L: "선수수탁사업비(당기)",
  M: "사업비예수부가세(당기)",
  N: "선수수탁사업비(전기)",
  O: "사업비예수부가세(전기)",
  P: "입금(+) 및 반환(-)",
  Q: "집행실적공급가액(당기)",
  R: "집행실적부가세(당기)",
  T: "집행실적공급가액(전기)",
  U: "집행실적(전기)",
  W: "실적조정(당기)",
  X: "실적조정(전기)",
};

/** 수기 조정 — manual: 초록색(수기수정), rounding: 노란색(단수조정) */
export interface Adjustment {
  id: string;
  wp: string;
  cust: string;
  col: AdjustableCol;
  amount: number;
  kind: "manual" | "rounding";
  memo: string;
}

export interface ErrorFix {
  id: string;
  side: "C" | "D"; // C: 선수수탁사업비, D: 집행실적
  amount: number;
  memo: string;
}

export interface Settings {
  researchPins: string[];
  /** 연구원 세세항 → PIN */
  researchSubItems: Record<string, string>;
  /** 정산이 완료되어 별도 관리하는 대표WP */
  excludedWps: string[];
  /** 수탁공사예납금 약정항목 */
  depositCommitment: string;
  /** 단수 차이로 보는 한도(원) */
  roundingLimit: number;
}

export const DEFAULT_SETTINGS: Settings = {
  researchPins: ["184", "294", "320"],
  researchSubItems: { "578": "184", "639": "294", "651": "320" },
  excludedWps: ["179121S54C", "179311C92C2"],
  depositCommitment: "116000000003",
  roundingLimit: 10,
};

/** 전기 결과 파일에서 읽은 정리용 행 */
export interface PriorRow {
  note: string;
  pin: string;
  wp: string;
  name: string;
  empNo: string;
  empName: string;
  cust: string;
  custName: string;
  taxType: string;
  kind: string;
  L: number;
  M: number;
  Q: number;
  R: number;
  S: number;
  W: number;
}

export interface Prior {
  label: string;
  rows: PriorRow[];
  /** 정산 이력 구역 (B~AC열 값 그대로) */
  history: Cell[][];
  historyKeys: Set<string>;
  summary?: { C: number; D: number };
  research: Record<string, number>;
  centers?: Set<string>;
  adjustments: Adjustment[];
  /** 결과 엑셀 '설정' 시트의 기준 설정 (이 화면에서 만든 파일만) */
  settings?: Partial<Settings>;
  /** 결과 엑셀을 만든 프로그램 버전 */
  version?: string;
}

export interface Inputs {
  raw: RawRow[];
  reg: RegRow[];
  master: MasterRow[];
  r142: R142Row[];
  r47: R47Row[];
  gl: GlRow[];
  deposits: DepositRow[];
  settlements: SettleRow[];
  prior?: Prior;
}

export interface Options {
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;
  label: string; // "2026년 6월말"
  priorLabel: string; // "2025년말"
  settings: Settings;
  adjustments: Adjustment[];
  errorFixes: ErrorFix[];
  /** 재무제표상 수탁사업자금(선택) */
  fsBalance?: number | null;
}

/** 정리용 시트 한 행 */
export interface LedgerRow {
  key: string;
  note: string;
  pin: string;
  wp: string;
  name: string;
  empNo: string;
  empName: string;
  cust: string;
  custName: string;
  taxType: string;
  kind: string;
  isNew: boolean;
  v: Record<AmountCol, number>;
  /** 조정된 열 → 구분 */
  adjusted: Partial<Record<AmountCol, { kind: Adjustment["kind"]; memo: string }>>;
}

export interface CenterRow extends RegRow {
  exec: number;
  excluded: boolean;
  research: boolean;
  isNewCenter: boolean;
  isNewProject: boolean;
}

export interface DiffRow {
  code: string;
  label: string;
  pin: string;
  r47: number;
  r142: number;
  diff: number;
  research: boolean;
  /** 47레포트(수탁공사 세항)에 없는 세세항 — 참고용 */
  outside?: boolean;
}

export type GlGroup = "deposit" | "refund" | "researchDeposit" | "researchRefund" | "excluded" | "offset" | "reversed";

export interface GlClassified extends GlRow {
  group: GlGroup;
  pin: string;
  wp: string;
  /** 입금현황/정산현황상 금액 */
  systemAmount: number | null;
}

export interface WpCheckRow {
  wp: string;
  deposit: number; // 입금현황
  calc: number; // 입금(+)반환(-) + 예수부가세 증감
  diff: number;
}

export interface ResearchRow {
  pin: string;
  label: string;
  prior: number;
  deposit: number;
  exec: number;
  refund: number;
  balance: number;
}

export interface SummaryLine {
  label: string;
  C: number | null;
  D: number | null;
  E: number;
}

export interface Check {
  label: string;
  ok: boolean;
  expected: number;
  actual: number;
  note?: string;
}

export type ActionCategory =
  | "실적배치"
  | "예산관리센터 등록"
  | "예산집행실적 차이"
  | "입금전표 점검"
  | "원장 미매칭"
  | "사유 요청"
  | "자료 확인";

export interface Action {
  category: ActionCategory;
  tcode?: string;
  target: string;
  detail: string;
  amount?: number;
}

export interface Suggestion {
  id: string;
  reason: string;
  adjustments: Adjustment[];
}

export interface Result {
  options: Options;
  unsettled: LedgerRow[];
  settledNow: LedgerRow[];
  totals: { unsettled: Record<AmountCol, number>; settledNow: Record<AmountCol, number>; all: Record<AmountCol, number> };
  centers: CenterRow[];
  r142: (R142Row & { subItem: string; pin: string })[];
  r142Dropped: R142Row[];
  diffs: DiffRow[];
  gl: GlClassified[];
  glTotals: Record<GlGroup, number>;
  wpChecks: WpCheckRow[];
  research: ResearchRow[];
  summary: SummaryLine[];
  fsDiff: number | null;
  checks: Check[];
  actions: Action[];
  suggestions: Suggestion[];
  warnings: string[];
  dept: Map<string, string>;
}
