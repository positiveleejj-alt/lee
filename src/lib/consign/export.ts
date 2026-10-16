import ExcelJS from "exceljs";
import type { AmountCol, Inputs, LedgerRow, Result, GlGroup } from "./types";
import { ADJUSTABLE_LABEL } from "./types";
import { settingsToRows } from "./settings";
import { sum } from "./util";
import { CONSIGN_VERSION } from "./version";

const NUM = "#,##0;[Red]-#,##0";
const FILL = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const HEAD = FILL("FFE2E8F0");
const TOTAL = FILL("FFF1F5F9");
const GREEN = FILL("FFC6EFCE");
const YELLOW = FILL("FFFFEB9C");
const BLUE = FILL("FFDDEBF7");
const THIN: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

type V = string | number | boolean | null | undefined;

function head(ws: ExcelJS.Worksheet, row: number, startCol: number, labels: string[]) {
  labels.forEach((l, i) => {
    const c = ws.getCell(row, startCol + i);
    c.value = l;
    c.fill = HEAD;
    c.font = { bold: true, size: 9 };
    c.border = THIN;
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
}

function put(ws: ExcelJS.Worksheet, row: number, startCol: number, values: V[], opts: { fill?: ExcelJS.Fill; bold?: boolean } = {}) {
  values.forEach((v, i) => {
    const c = ws.getCell(row, startCol + i);
    c.value = v === undefined ? null : v;
    c.border = THIN;
    if (typeof v === "number") c.numFmt = NUM;
    if (opts.fill) c.fill = opts.fill;
    if (opts.bold) c.font = { bold: true };
  });
}

/** 객체 배열을 표로 */
function table<T>(ws: ExcelJS.Worksheet, row: number, cols: [string, (r: T) => V][], rows: T[]) {
  head(ws, row, 1, cols.map((c) => c[0]));
  rows.forEach((r, i) => put(ws, row + 1 + i, 1, cols.map((c) => c[1](r))));
  ws.views = [{ state: "frozen", ySplit: row }];
  return row + rows.length + 1;
}

function widths(ws: ExcelJS.Worksheet, w: Record<string, number>) {
  for (const [k, v] of Object.entries(w)) ws.getColumn(k).width = v;
}

const LEDGER_COLS: AmountCol[] = ["L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA", "AB", "AC"];

function ledgerRow(ws: ExcelJS.Worksheet, row: number, r: LedgerRow) {
  put(ws, row, 2, [r.note, r.pin, r.wp, r.name, r.empNo, r.empName, r.cust, r.custName, r.taxType, r.kind, ...LEDGER_COLS.map((c) => r.v[c])]);
  for (const [col, a] of Object.entries(r.adjusted)) {
    if (!a) continue;
    const cell = ws.getCell(`${col}${row}`);
    cell.fill = a.kind === "rounding" ? YELLOW : GREEN;
    if (a.memo) cell.note = a.memo;
    // 입금(+)반환(-)은 선수수탁사업비 조정의 결과이기도 하므로 함께 표시
    if (col === "L" || col === "M") ws.getCell(`P${row}`).fill = cell.fill;
  }
  if (r.note === "정산현황 기준") ws.getCell(`Q${row}`).fill = BLUE;
}

export async function buildWorkbook(result: Result, inputs: Inputs): Promise<ArrayBuffer> {
  const { options } = result;
  const cur = options.label;
  const prv = options.priorLabel || "전기말";
  const wb = new ExcelJS.Workbook();
  wb.creator = "수탁사업비 정리";
  wb.created = new Date();

  /* 총괄표 */
  {
    const ws = wb.addWorksheet("총괄표");
    widths(ws, { A: 2, B: 46, C: 20, D: 20, E: 20, F: 10, G: 4, H: 30, I: 20 });
    ws.getCell("B2").value = `${cur} 기준 수탁사업비 잔액`;
    ws.getCell("B2").font = { bold: true, size: 13 };
    head(ws, 3, 2, ["구분", "선수수탁사업비(a)", "집행실적공급가액(b)", "수탁사업자금(a-b)"]);
    result.summary.forEach((s, i) => {
      const strong = s.label.startsWith(cur);
      put(ws, 4 + i, 2, [s.label, s.C, s.D, s.E], strong ? { fill: TOTAL, bold: true } : {});
    });
    let r = 17;
    ws.getCell(`B${r}`).value = `${prv} 기준 오류 수정 내역`;
    ws.getCell(`B${r}`).font = { bold: true };
    r++;
    head(ws, r, 2, ["내용", "선수수탁사업비", "집행실적"]);
    for (const f of options.errorFixes) put(ws, ++r, 2, [f.memo, f.side === "C" ? f.amount : null, f.side === "D" ? f.amount : null]);
    if (options.fsBalance != null) {
      head(ws, 3, 8, ["재무제표 대사", "금액"]);
      put(ws, 4, 8, ["재무제표상 수탁사업자금", options.fsBalance]);
      put(ws, 5, 8, ["계산된 수탁사업자금", result.summary[result.summary.length - 1].E]);
      put(ws, 6, 8, ["차이", result.fsDiff], { bold: true });
    }
  }

  /* 잔여사업비_배포용 */
  {
    const ws = wb.addWorksheet("잔여사업비_배포용");
    widths(ws, { A: 2, B: 8, C: 7, D: 14, E: 40, F: 10, G: 9, H: 10, I: 24, J: 8, K: 8, L: 18, M: 16, N: 18, O: 18, P: 16, Q: 18, R: 18, S: 18, T: 12, U: 9, V: 11, W: 30, X: 12 });
    ws.getCell("B1").value = `${cur} 기준 미정산 수탁사업비 현황`;
    ws.getCell("B1").font = { bold: true, size: 13 };
    head(ws, 3, 2, [
      "비고", "PIN 코드", "대표WP", "사업명", "사번", "담당자명", "고객코드", "고객명", "과세여부", "수탁구분",
      "선수수탁사업비\n(A)", "사업비예수부가세\n(B)", "선수수탁사업비(부가세포함)\n(A+B)",
      "집행실적공급가액\n(C)", "집행실적부가세\n(D)", "집행실적(부가세포함)\n(C+D)", "잔여사업비\n(A-C)",
      "사업별 잔여사업비 합계", "담당본부", "준공여부", "준공시기", "미정산사유", "정산예정시기",
    ]);
    ws.getRow(3).height = 42;
    // 같은 대표WP를 묶어서 배치
    const order: string[] = [];
    const groups = new Map<string, LedgerRow[]>();
    for (const r of result.unsettled) {
      if (!groups.has(r.wp)) {
        groups.set(r.wp, []);
        order.push(r.wp);
      }
      groups.get(r.wp)!.push(r);
    }
    let row = 4;
    for (const wp of order) {
      const rs = groups.get(wp)!;
      const start = row;
      for (const r of rs) {
        const v = r.v;
        put(ws, row, 2, [
          r.note, r.pin, r.wp, r.name, r.empNo, r.empName, r.cust, r.custName, r.taxType, r.kind,
          v.L, v.M, v.L + v.M, v.Q, v.R, v.S, v.AC, null, result.dept.get(r.wp) ?? "", "", "", "", "",
        ]);
        if (v.AC < 0) ws.getCell(`R${row}`).font = { color: { argb: "FFDC2626" }, bold: true };
        row++;
      }
      ws.getCell(`S${start}`).value = sum(rs, (r) => r.v.AC);
      ws.getCell(`S${start}`).numFmt = NUM;
      ws.getCell(`S${start}`).alignment = { vertical: "middle" };
      if (rs.length > 1) {
        ws.mergeCells(`S${start}:S${row - 1}`);
        ws.mergeCells(`D${start}:D${row - 1}`);
        ws.getCell(`D${start}`).alignment = { vertical: "middle" };
      }
    }
    const t = result.totals.unsettled;
    put(ws, row, 2, ["합계", "", "", "", "", "", "", "", "", "", t.L, t.M, t.L + t.M, t.Q, t.R, t.S, t.AC, t.AC], { fill: TOTAL, bold: true });
    row += 3;
    ws.getCell(`B${row}`).value = "연구원";
    ws.getCell(`B${row}`).font = { bold: true };
    row++;
    head(ws, row, 2, ["비고", "PIN 코드", "", "사업명", "", "", "", "", "", "", "선수수탁사업비\n(A)", "", "", "집행실적\n(C)", "", "", "잔여사업비\n(A-C)"]);
    for (const r of result.research) {
      put(ws, ++row, 2, ["", r.pin, "", r.label, "", "", "", "", "", "", r.prior + r.deposit, 0, r.prior + r.deposit, r.exec + r.refund, 0, r.exec + r.refund, r.balance]);
    }
    put(ws, ++row, 2, ["합계", "", "", "", "", "", "", "", "", "",
      sum(result.research, (r) => r.prior + r.deposit), 0, sum(result.research, (r) => r.prior + r.deposit),
      sum(result.research, (r) => r.exec + r.refund), 0, sum(result.research, (r) => r.exec + r.refund),
      sum(result.research, (r) => r.balance)], { fill: TOTAL, bold: true });
    ws.views = [{ state: "frozen", ySplit: 3, xSplit: 5 }];
    ws.autoFilter = { from: "B3", to: "X3" };
  }

  /* 잔여사업비_정리용 — 다음 결산 때 전기 자료로 다시 읽히는 형식 */
  {
    const ws = wb.addWorksheet("잔여사업비_정리용");
    widths(ws, { A: 2, B: 10, C: 7, D: 14, E: 36, F: 10, G: 9, H: 10, I: 22, J: 8, K: 8 });
    for (const c of LEDGER_COLS) ws.getColumn(c).width = 17;
    ws.getCell("L2").value = "수기수정";
    ws.getCell("L2").fill = GREEN;
    ws.getCell("M2").value = "단수조정";
    ws.getCell("M2").fill = YELLOW;
    ws.getCell("N2").value = "정산현황 기준";
    ws.getCell("N2").fill = BLUE;
    ws.getCell("B3").value = "미정산 사업(연구원제외)";
    ws.getCell("B3").font = { bold: true };
    head(ws, 4, 2, ["비고", "PIN 코드", "대표WP", "사업명", "사번", "담당자명", "고객코드", "고객명", "과세여부", "수탁구분"]);
    for (const [c, l] of [["L", "선수수탁사업비"], ["Q", "집행실적"], ["AC", "잔여사업비"]]) {
      ws.getCell(`${c}4`).value = l;
      ws.getCell(`${c}4`).font = { bold: true };
    }
    head(ws, 5, 12, [
      `선수수탁사업비(${cur})`, `사업비예수부가세(${cur})`, `선수수탁사업비(${prv})`, `사업비예수부가세(${prv})`, "입금(+) 및 반환(-)",
      `집행실적공급가액(${cur})`, `집행실적부가세(${cur})`, `집행실적(${cur})`, `집행실적공급가액(${prv})`, `집행실적(${prv})`,
      `실적(${cur})`, `실적조정(${cur})`, `실적조정(${prv})`, "실적조정 증감", "예산집행실적", "예산집행실적과의 차이", "실적분리", "잔여사업비(L-Q)",
    ]);
    ws.getRow(5).height = 36;
    let row = 6;
    for (const r of result.unsettled) ledgerRow(ws, row++, r);
    const tu = result.totals.unsettled;
    put(ws, row, 2, ["합계", "", "", "", "", "", "", "", "", "", ...LEDGER_COLS.map((c) => tu[c])], { fill: TOTAL, bold: true });
    row += 2;
    ws.getCell(`B${row}`).value = `${cur} 정산`;
    ws.getCell(`B${row}`).font = { bold: true };
    row++;
    for (const r of result.settledNow) ledgerRow(ws, row++, r);
    ws.getCell(`AB${row}`).value = `${cur} 반납`;
    ws.getCell(`AC${row}`).value = result.totals.settledNow.AC;
    ws.getCell(`AC${row}`).numFmt = NUM;
    ws.getCell(`AC${row}`).font = { bold: true };
    row += 2;
    for (const h of inputs.prior?.history ?? []) {
      h.forEach((v, i) => {
        if (v == null || v === "") return;
        const c = ws.getCell(row, 2 + i);
        c.value = v instanceof Date ? v : (v as V) ?? null;
        if (typeof v === "number") c.numFmt = NUM;
      });
      row++;
    }
    ws.views = [{ state: "frozen", ySplit: 5, xSplit: 5 }];
  }

  /* 연구비 */
  {
    const ws = wb.addWorksheet("연구비");
    widths(ws, { A: 2, B: 4, C: 8, D: 34, E: 4, F: 4, G: 4, H: 10, I: 18, J: 18, K: 18, L: 18, M: 18 });
    head(ws, 2, 3, ["PIN", "세세항"]);
    head(ws, 2, 8, ["사업PIN", `${prv} 잔액`, "입금", "집행", "반납", `${cur} 잔액`]);
    result.research.forEach((r, i) => {
      put(ws, 3 + i, 3, [r.pin, r.label]);
      put(ws, 3 + i, 8, [r.pin, r.prior, r.deposit, r.exec, r.refund, r.balance]);
    });
    const tr = 3 + result.research.length;
    put(ws, tr, 8, ["합계", ...(["prior", "deposit", "exec", "refund", "balance"] as const).map((k) => sum(result.research, (r) => r[k]))], { fill: TOTAL, bold: true });
    const rr = inputs.raw.filter((r) => options.settings.researchPins.includes(r.pin));
    ws.getCell(`B${tr + 3}`).value = "연구원 사업 현황 (시스템로우데이터)";
    ws.getCell(`B${tr + 3}`).font = { bold: true };
    head(ws, tr + 4, 2, ["정산", "PIN", "대표WP", "사업명", "고객명", "선수수탁사업비", "집행실적공급가액", "실적조정"]);
    rr.forEach((r, i) => put(ws, tr + 5 + i, 2, [r.settled ? "정산" : "", r.pin, r.wp, r.name, r.custName, r.advance, r.exec, r.execAdj]));
  }

  /* 차이 */
  {
    const ws = wb.addWorksheet("차이");
    widths(ws, { A: 2, B: 8, C: 48, D: 8, E: 20, F: 20, G: 18 });
    head(ws, 2, 2, ["세세항", "세세항명", "PIN", "수탁공사 세항 전체\n47레포트(A)", "등록된 예산관리센터\n142레포트(B)", "차이(A-B)"]);
    ws.getRow(2).height = 32;
    let row = 3;
    const main = result.diffs.filter((d) => !d.research && !d.outside);
    for (const d of main) {
      put(ws, row, 2, [d.code, d.label, d.pin, d.r47, d.r142, d.diff]);
      if (d.diff !== 0) ws.getCell(`G${row}`).fill = YELLOW;
      row++;
    }
    put(ws, row++, 2, ["합계", "", "", sum(main, (d) => d.r47), sum(main, (d) => d.r142), sum(main, (d) => d.diff)], { fill: TOTAL, bold: true });
    row += 1;
    ws.getCell(`B${row++}`).value = "연구원";
    head(ws, row++, 2, ["세세항", "세세항명", "PIN", "47레포트(A)"]);
    for (const d of result.diffs.filter((x) => x.research)) put(ws, row++, 2, [d.code, d.label, d.pin, d.r47]);
    const out = result.diffs.filter((d) => d.outside);
    if (out.length) {
      row += 1;
      ws.getCell(`B${row++}`).value = "참고: 142레포트에만 있는 세세항 (수탁공사 세항 외)";
      head(ws, row++, 2, ["세세항", "", "PIN", "", "142레포트"]);
      for (const d of out) put(ws, row++, 2, [d.code, "", d.pin, null, d.r142]);
    }
  }

  /* 검증결과 */
  {
    const ws = wb.addWorksheet("검증결과");
    widths(ws, { A: 6, B: 70, C: 20, D: 20, E: 18, F: 40 });
    table(ws, 1, [
      ["결과", (c) => (c.ok ? "일치" : "불일치")],
      ["검증 항목", (c) => c.label],
      ["기대값", (c) => c.expected],
      ["계산값", (c) => c.actual],
      ["차이", (c) => c.actual - c.expected],
      ["비고", (c) => c.note ?? ""],
    ], result.checks);
    result.checks.forEach((c, i) => (ws.getCell(`A${i + 2}`).fill = c.ok ? GREEN : FILL("FFFECACA")));
  }

  /* 조치목록 */
  {
    const ws = wb.addWorksheet("조치목록");
    widths(ws, { A: 16, B: 24, C: 26, D: 90, E: 18, F: 10 });
    table(ws, 1, [
      ["구분", (a) => a.category],
      ["SAP 화면", (a) => a.tcode ?? ""],
      ["대상", (a) => a.target],
      ["내용", (a) => a.detail],
      ["금액", (a) => a.amount ?? null],
      ["처리", () => ""],
    ], result.actions);
    ws.autoFilter = { from: "A1", to: "F1" };
  }

  /* 조정내역 — 다음 결산 때 이월 제안에 쓰임 */
  {
    const ws = wb.addWorksheet("조정내역");
    widths(ws, { A: 14, B: 12, C: 28, D: 18, E: 10, F: 50 });
    table(ws, 1, [
      ["대표WP", (a) => a.wp],
      ["고객코드", (a) => a.cust],
      ["열", (a) => `${a.col} ${ADJUSTABLE_LABEL[a.col]}`],
      ["금액", (a) => a.amount],
      ["구분", (a) => (a.kind === "rounding" ? "단수조정" : "수기수정")],
      ["메모", (a) => a.memo],
    ], options.adjustments);
  }

  /* 설정 — 기준 설정과 프로그램 버전. 다음 결산 때 전기 결과 파일로 올리면 그대로 이어진다 */
  {
    const ws = wb.addWorksheet("설정");
    widths(ws, { A: 30, B: 50 });
    table(ws, 1, [
      ["항목", (r) => r[0]],
      ["값", (r) => r[1]],
    ], settingsToRows(options.settings, CONSIGN_VERSION));
    ws.getCell("D2").value = "다음 결산 때 이 파일을 전기 결과 파일로 올리면 위 기준이 자동으로 적용됩니다.";
  }

  /* 등록된 예산관리센터 */
  {
    const ws = wb.addWorksheet("등록된 예산관리센터");
    widths(ws, { A: 8, B: 14, C: 10, D: 8, E: 14, F: 44, G: 10, H: 11, I: 16, J: 8, K: 8, L: 10, M: 10 });
    const yn = (b: boolean) => (b ? "여" : "부");
    table(ws, 1, [
      ["PIN코드", (c) => c.pin], ["대표WP", (c) => c.wp], ["고객코드", (c) => c.cust], ["예산구분", (c) => c.budgetType],
      ["예산관리센터", (c) => c.center], ["내역", (c) => c.desc], ["등록자", (c) => c.regUser], ["등록일", (c) => c.regDate],
      ["예산집행실적", (c) => c.exec], ["정산여부", (c) => yn(c.excluded)], ["연구원", (c) => yn(c.research)],
      ["신규예산관리센터여부", (c) => yn(c.isNewCenter)], ["신규사업여부", (c) => yn(c.isNewProject)],
    ], result.centers);
    result.centers.forEach((c, i) => {
      if (c.isNewCenter) ws.getCell(`L${i + 2}`).fill = YELLOW;
    });
    ws.autoFilter = { from: "A1", to: "M1" };
  }

  /* 입금 및 반환 확인 */
  {
    const ws = wb.addWorksheet("입금 및 반환 확인");
    widths(ws, { A: 2, B: 12, C: 6, D: 5, E: 11, F: 5, G: 18, H: 6, I: 4, J: 12, K: 50, L: 10, M: 10, N: 15, O: 18, P: 14, Q: 6, R: 14 });
    ws.getCell("A2").value = " G/L 계정  21119002  선수수탁사업비";
    const sections: [GlGroup, string, string][] = [
      ["deposit", "입금", "시스템상 입금현황"],
      ["refund", "정산(반납)", "시스템상 정산금액"],
      ["researchDeposit", "연구원_입금", "시스템상 입금현황"],
      ["researchRefund", "연구원_정산", "시스템상 정산금액"],
      ["excluded", "정산 완료 예외 사업", ""],
      ["offset", "실적 상계 (약정항목 9999999999999 등)", ""],
      ["reversed", "기간 내 역분개 (자동 제외)", ""],
    ];
    let row = 4;
    for (const [g, title, sys] of sections) {
      const rows = result.gl.filter((x) => x.group === g);
      if (!rows.length && !["deposit", "refund"].includes(g)) continue;
      put(ws, row, 2, [title, "", "", "", "합계", sum(rows, (x) => x.amount)], { bold: true });
      row++;
      head(ws, row++, 2, ["전표 번호", "BusA", "유형", "전기일", "키", "금액(현지 통화)", "L통화", "Tx", "반제전표", "텍스트", "고객", "사용자", "약정 항목", sys, "차이", "PIN", "대표WP"]);
      for (const x of rows) {
        const isDeposit = g === "deposit" || g === "researchDeposit";
        const diff = x.systemAmount == null ? null : isDeposit ? x.amount + x.systemAmount : x.amount - x.systemAmount;
        put(ws, row, 2, [x.docNo, x.busArea, x.docType, x.postDate, x.postKey, x.amount, "KRW", "", x.clearingDoc, x.text, x.cust, x.user, x.commitment, x.systemAmount, diff, x.pin, x.wp]);
        if (g === "deposit" && x.systemAmount == null) ws.getCell(`O${row}`).fill = YELLOW;
        row++;
      }
      row += 2;
    }
  }

  /* 입금 및 반환 검증 (대표WP별) */
  {
    const ws = wb.addWorksheet("입금 및 반환 검증");
    widths(ws, { A: 2, B: 14, C: 18, D: 22, E: 18 });
    head(ws, 2, 2, ["대표WP", "입금현황(당기)", "입금(+)반환(-) + 예수부가세 증감", "차이"]);
    let row = 3;
    for (const w of result.wpChecks) {
      put(ws, row, 2, [w.wp, w.deposit, w.calc, w.diff]);
      if (w.diff !== 0) ws.getCell(`E${row}`).fill = YELLOW;
      row++;
    }
    put(ws, row, 2, ["합계", sum(result.wpChecks, (w) => w.deposit), sum(result.wpChecks, (w) => w.calc), sum(result.wpChecks, (w) => w.diff)], { fill: TOTAL, bold: true });
  }

  /* 원자료 */
  table(wb.addWorksheet("142레포트"), 1, [
    ["세목코드", (r) => r.itemCode], ["예산관리센터", (r) => r.center], ["예산센터내역", (r) => r.centerDesc], ["시행부서", (r) => r.dept],
    ["확정예산", (r) => r.confirmed], ["배정예산(A)", (r) => r.assigned], ["지출원인행위(B)", (r) => r.committed], ["집행실적(C)", (r) => r.exec],
    ["잔액(A-C)", (r) => r.balance], ["세세항", (r) => r.subItem], ["PIN", (r) => r.pin],
  ], result.r142);
  table(wb.addWorksheet("47레포트"), 1, [
    ["항", (r) => r.hang], ["세항", (r) => r.seHang], ["세세항", (r) => r.seseHang], ["배정예산(A)", (r) => r.assigned],
    ["지출원인행위(B)", (r) => r.committed], ["집행실적(C)", (r) => r.exec],
  ], inputs.r47);
  table(wb.addWorksheet("시스템로우데이터"), 1, [
    ["정산", (r) => (r.settled ? "@5B@" : "")], ["PIN 코드", (r) => r.pin], ["대표WP", (r) => r.wp], ["사업명", (r) => r.name],
    ["사번", (r) => r.empNo], ["담당자명", (r) => r.empName], ["고객코드", (r) => r.cust], ["고객명", (r) => r.custName],
    ["과세여부", (r) => r.taxType], ["수탁구분", (r) => r.kind], ["선수수탁사업비(A)", (r) => r.advance], ["사업비예수부가세", (r) => r.advanceVat],
    ["사업관리비", (r) => r.mgmtFee], ["집행실적공급가액(B)", (r) => r.exec], ["집행실적부가세", (r) => r.execVat], ["집행실적", (r) => r.execTotal],
    ["실적조정", (r) => r.execAdj], ["실적분리", (r) => r.execSplit], ["사업시작", (r) => r.start], ["사업종료", (r) => r.end],
  ], inputs.raw);
  table(wb.addWorksheet("입금현황"), 1, [
    ["PIN 코드", (r) => r.pin], ["대표WP", (r) => r.wp], ["차수", (r) => r.seq], ["전표번호", (r) => r.docNo], ["회계년도", (r) => r.fiscalYear],
    ["전기일", (r) => r.postDate], ["입금액", (r) => r.amount], ["선수수탁사업비", (r) => r.advance], ["사업관리비", (r) => r.mgmtFee], ["처리일자", (r) => r.procDate],
  ], inputs.deposits);
  table(wb.addWorksheet("정산현황"), 1, [
    ["PIN 코드", (r) => r.pin], ["대표WP", (r) => r.wp], ["전표번호", (r) => r.docNo], ["전기일", (r) => r.postDate],
    ["선수수탁사업비(A)", (r) => r.advance], ["사업비예수부가세", (r) => r.advanceVat], ["사업관리비", (r) => r.mgmtFee],
    ["집행실적공급가(B)", (r) => r.exec], ["집행실적부가세", (r) => r.execVat], ["집행실적", (r) => r.execTotal], ["잔여사업비", (r) => r.remain],
    ["실적조정액", (r) => r.execAdj], ["이자수익", (r) => r.interest], ["정산금액", (r) => r.settleAmount],
  ], inputs.settlements);

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
