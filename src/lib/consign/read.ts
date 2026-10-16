import * as XLSX from "xlsx";
import type { Sheets } from "./parse";
import type { Cell } from "./types";

/**
 * 시트 범위를 A1부터 실제 마지막 셀까지로 맞춘다.
 * - A열이 비어 있어도 배열 0번 = A열이 되도록 (열 위치를 쓰는 정산 이력 복사 등)
 * - 서식만 남은 빈 행(예: 1,048,576행까지 잡힌 범위)을 읽지 않도록
 */
function normalizeRange(ws: XLSX.WorkSheet) {
  let maxR = -1;
  let maxC = -1;
  for (const k of Object.keys(ws)) {
    if (k[0] === "!") continue;
    const { r, c } = XLSX.utils.decode_cell(k);
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  ws["!ref"] = maxR < 0 ? "A1:A1" : XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
}

/** 엑셀 파일(xlsx/xls/csv) → 시트별 2차원 배열. 날짜는 엑셀 일련번호로 둔다. */
export function readSheets(data: ArrayBuffer | Uint8Array): Sheets {
  const wb = XLSX.read(data, { type: "array", cellDates: false, cellFormula: false, cellHTML: false, cellText: false });
  const out: Sheets = {};
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    normalizeRange(ws);
    out[name] = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
  }
  return out;
}
