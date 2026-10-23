const won = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });

export function fmtAmount(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n) || n === 0) return n === 0 ? "-" : "";
  return n < 0 ? `(${won.format(Math.abs(n))})` : won.format(n);
}

export function fmtNumber(value: number | string | null | undefined, digits = 0): string {
  if (value === null || value === undefined || value === "") return "";
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat("ko-KR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(n);
}

export function fmtPercent(value: number, digits = 2): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 10);
}

/** 공공 API 의 yyyymmdd 문자열 → yyyy-mm-dd */
export function fmtYmd(value: string | null | undefined): string {
  const m = (value ?? "").trim().match(/^(\d{4})(\d{2})(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : (value ?? "");
}

export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function periodLabel(p: { fiscal_year: number; period_no: number }): string {
  return `${p.fiscal_year}년 ${String(p.period_no).padStart(2, "0")}월`;
}

export function toNumber(v: FormDataEntryValue | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const s = String(v).replace(/[,\s]/g, "");
  if (s === "") return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function toStr(v: FormDataEntryValue | null | undefined): string {
  return v === null || v === undefined ? "" : String(v).trim();
}

/** CSV 생성 (엑셀 한글 호환을 위해 BOM 추가) */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))];
  return "﻿" + lines.join("\r\n");
}
