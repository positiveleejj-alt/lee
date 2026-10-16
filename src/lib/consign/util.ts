import type { Cell } from "./types";

/** 헤더 비교용: 공백·줄바꿈 제거 */
export const norm = (v: Cell | undefined): string =>
  v == null ? "" : String(v).replace(/\s+/g, "");

/** 코드값(고객코드·PIN·WP 등)을 문자열로 정규화 */
export function code(v: Cell | undefined): string {
  if (v == null) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (v instanceof Date) return isoDate(v);
  return String(v).trim();
}

/** 금액 → 정수(원). 숫자가 아니면 0 */
export function num(v: Cell | undefined): number {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : 0;
  if (typeof v === "boolean" || v instanceof Date) return 0;
  const s = v.replace(/[,\s₩]/g, "");
  // SAP 음수 표기 "1,000-"
  const neg = /-$/.test(s);
  const n = Number(neg ? "-" + s.slice(0, -1) : s);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 날짜 셀 → YYYY-MM-DD */
export function date(v: Cell | undefined): string {
  if (v == null || v === "") return "";
  if (v instanceof Date) return isoDate(v);
  if (typeof v === "number") {
    // 엑셀 일련번호
    const ms = Math.round((v - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : s;
}

/** 약정항목: 앞자리 0 제거 */
export const commitment = (v: Cell | undefined) => code(v).replace(/^0+/, "");

export const keyOf = (wp: string, cust: string) => `${wp}|${cust}`;

export function sum<T>(rows: T[], f: (r: T) => number): number {
  let s = 0;
  for (const r of rows) s += f(r);
  return s;
}

export function groupSum<T>(rows: T[], k: (r: T) => string, f: (r: T) => number): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(k(r), (m.get(k(r)) ?? 0) + f(r));
  return m;
}

export const fmt = (n: number) => n.toLocaleString("ko-KR");

let seq = 0;
export const uid = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;
