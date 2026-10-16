import * as XLSX from "xlsx";
import type { Sheets } from "./parse";
import type { Cell } from "./types";

/** 엑셀 파일(xlsx/xls/csv) → 시트별 2차원 배열. 날짜는 엑셀 일련번호로 둔다. */
export function readSheets(data: ArrayBuffer | Uint8Array): Sheets {
  const wb = XLSX.read(data, { type: "array", cellDates: false, cellFormula: false, cellHTML: false, cellText: false });
  const out: Sheets = {};
  for (const name of wb.SheetNames) {
    out[name] = XLSX.utils.sheet_to_json<Cell[]>(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true });
  }
  return out;
}
