import type {
  Adjustment,
  AdjustableCol,
  Cell,
  DepositRow,
  FileKind,
  GlRow,
  Inputs,
  MasterRow,
  Prior,
  PriorRow,
  R142Row,
  R47Row,
  RawRow,
  RegRow,
  SettleRow,
} from "./types";
import { ADJUSTABLE_LABEL } from "./types";
import { settingsFromGrid } from "./settings";
import { code, commitment, date, keyOf, norm, num, uid } from "./util";

export type Grid = Cell[][];
export type Sheets = Record<string, Grid>;

export const KIND_LABEL: Record<FileKind, string> = {
  raw: "수탁사업 현황 (ZRFIGL0058 전체)",
  reg: "등록된 예산관리센터 (ZRFIGL0057 모든 예산코드)",
  master: "수탁공사 기본정보 (ZRFIGL0057, 담당본부)",
  r142: "사업비 예산실적 (ZRCOCC0142)",
  r47: "세세항별 실적 (ZRCOCC0047)",
  gl: "선수수탁사업비 원장 (21119002)",
  deposit: "입금현황 (ZRFIGL0058)",
  settle: "정산현황 (ZRFIGL0058)",
  prior: "전기 결과 파일",
};

export const REQUIRED_KINDS: FileKind[] = ["raw", "reg", "r142", "r47", "gl", "deposit", "settle", "prior"];

type Header = { row: number; cols: string[] };

function findHeader(grid: Grid, test: (cols: string[]) => boolean, maxScan = 15): Header | null {
  for (let i = 0; i < Math.min(grid.length, maxScan); i++) {
    const cols = (grid[i] ?? []).map((c) => norm(c));
    if (test(cols)) return { row: i, cols };
  }
  return null;
}

/** 헤더에서 열 찾기: 정확히 일치 → 접두 일치 순 */
function col(h: Header, ...names: string[]): number {
  for (const n of names) {
    const i = h.cols.indexOf(norm(n));
    if (i >= 0) return i;
  }
  for (const n of names) {
    const i = h.cols.findIndex((c) => c.startsWith(norm(n)));
    if (i >= 0) return i;
  }
  return -1;
}

const has = (cols: string[], ...names: string[]) => names.every((n) => cols.includes(norm(n)));
const hasPrefix = (cols: string[], p: string) => cols.some((c) => c.startsWith(norm(p)));

const DETECTORS: { kind: FileKind; test: (c: string[]) => boolean }[] = [
  { kind: "gl", test: (c) => has(c, "전표번호", "약정항목") && hasPrefix(c, "금액") },
  { kind: "settle", test: (c) => has(c, "전표번호", "정산금액") },
  { kind: "deposit", test: (c) => has(c, "전표번호", "입금액", "차수") },
  { kind: "r142", test: (c) => has(c, "세목코드", "예산관리센터") },
  { kind: "r47", test: (c) => has(c, "세세항") && hasPrefix(c, "집행실적") && !c.includes("세목코드") },
  { kind: "reg", test: (c) => has(c, "예산관리센터", "대표WP", "고객코드") },
  { kind: "raw", test: (c) => has(c, "대표WP", "고객코드", "선수수탁사업비(A)") },
  { kind: "master", test: (c) => has(c, "대표WP", "고객코드", "담당본부") },
];

export function detectKind(grid: Grid): { kind: FileKind; header: Header } | null {
  for (const d of DETECTORS) {
    const h = findHeader(grid, d.test);
    if (h) return { kind: d.kind, header: h };
  }
  return null;
}

/** 시트 하나를 해당 종류의 레코드로 변환 */
export function parseSheet(kind: FileKind, grid: Grid, h: Header): Partial<Inputs> {
  const body = grid.slice(h.row + 1).filter((r) => r && r.some((c) => c != null && c !== ""));
  const g = (r: Cell[], i: number) => (i >= 0 ? r[i] : null);

  switch (kind) {
    case "raw": {
      const c = {
        flag: col(h, "정산"),
        pin: col(h, "PIN코드"),
        wp: col(h, "대표WP"),
        name: col(h, "사업명"),
        empNo: col(h, "사번"),
        empName: col(h, "담당자명"),
        cust: col(h, "고객코드"),
        custName: col(h, "고객명"),
        tax: col(h, "과세여부"),
        kind: col(h, "수탁구분"),
        advance: col(h, "선수수탁사업비(A)"),
        advanceVat: col(h, "사업비예수부가세"),
        mgmt: col(h, "사업관리비"),
        exec: col(h, "집행실적공급가액(B)"),
        execVat: col(h, "집행실적부가세"),
        execTotal: col(h, "집행실적"),
        adj: col(h, "실적조정"),
        split: col(h, "실적분리"),
        start: col(h, "사업시작"),
        end: col(h, "사업종료"),
      };
      const raw: RawRow[] = body
        .filter((r) => code(g(r, c.wp)))
        .map((r) => ({
          settled:
            r.some((x) => typeof x === "string" && /^@5B@$/i.test(x.trim())) ||
            ["X", "Y", "완료", "정산"].includes(code(g(r, c.flag)).toUpperCase()),
          pin: code(g(r, c.pin)),
          wp: code(g(r, c.wp)),
          name: code(g(r, c.name)),
          empNo: code(g(r, c.empNo)),
          empName: code(g(r, c.empName)),
          cust: code(g(r, c.cust)),
          custName: code(g(r, c.custName)),
          taxType: code(g(r, c.tax)),
          kind: code(g(r, c.kind)),
          advance: num(g(r, c.advance)),
          advanceVat: num(g(r, c.advanceVat)),
          mgmtFee: num(g(r, c.mgmt)),
          exec: num(g(r, c.exec)),
          execVat: num(g(r, c.execVat)),
          execTotal: num(g(r, c.execTotal)),
          execAdj: num(g(r, c.adj)),
          execSplit: num(g(r, c.split)),
          start: date(g(r, c.start)),
          end: date(g(r, c.end)),
        }));
      return { raw };
    }
    case "reg": {
      const c = {
        pin: col(h, "PIN코드"),
        wp: col(h, "대표WP"),
        cust: col(h, "고객코드"),
        type: col(h, "예산구분"),
        center: col(h, "예산관리센터"),
        desc: col(h, "내역"),
        date: col(h, "등록일"),
        user: col(h, "등록자"),
      };
      const reg: RegRow[] = body
        .filter((r) => code(g(r, c.center)))
        .map((r) => ({
          pin: code(g(r, c.pin)),
          wp: code(g(r, c.wp)),
          cust: code(g(r, c.cust)),
          budgetType: code(g(r, c.type)),
          center: code(g(r, c.center)),
          desc: code(g(r, c.desc)),
          regDate: date(g(r, c.date)),
          regUser: code(g(r, c.user)),
        }));
      return { reg };
    }
    case "master": {
      const c = { wp: col(h, "대표WP"), cust: col(h, "고객코드"), dept: col(h, "담당본부") };
      const master: MasterRow[] = body
        .filter((r) => code(g(r, c.wp)))
        .map((r) => ({ wp: code(g(r, c.wp)), cust: code(g(r, c.cust)), dept: code(g(r, c.dept)) }));
      return { master };
    }
    case "r142": {
      const c = {
        item: col(h, "세목코드"),
        center: col(h, "예산관리센터"),
        desc: col(h, "예산센터내역"),
        dept: col(h, "시행부서"),
        confirmed: col(h, "확정예산"),
        assigned: col(h, "배정예산(A)", "배정예산"),
        committed: col(h, "지출원인행위(B)", "지출원인행위"),
        exec: col(h, "집행실적(C)", "집행실적"),
        balance: col(h, "잔액(A-C)", "잔액"),
      };
      const r142: R142Row[] = body
        .filter((r) => code(g(r, c.center)))
        .map((r) => ({
          itemCode: code(g(r, c.item)),
          center: code(g(r, c.center)),
          centerDesc: code(g(r, c.desc)),
          dept: code(g(r, c.dept)),
          confirmed: num(g(r, c.confirmed)),
          assigned: num(g(r, c.assigned)),
          committed: num(g(r, c.committed)),
          exec: num(g(r, c.exec)),
          balance: num(g(r, c.balance)),
        }));
      return { r142 };
    }
    case "r47": {
      const c = {
        hang: col(h, "항"),
        seHang: col(h, "세항"),
        seseHang: col(h, "세세항"),
        assigned: col(h, "배정예산(A)", "배정예산"),
        committed: col(h, "지출원인행위(B)", "지출원인행위"),
        exec: col(h, "집행실적(C)", "집행실적"),
      };
      const r47: R47Row[] = body
        .filter((r) => code(g(r, c.seseHang)))
        .map((r) => ({
          hang: code(g(r, c.hang)),
          seHang: code(g(r, c.seHang)),
          seseHang: code(g(r, c.seseHang)),
          assigned: num(g(r, c.assigned)),
          committed: num(g(r, c.committed)),
          exec: num(g(r, c.exec)),
        }));
      return { r47 };
    }
    case "gl": {
      const c = {
        doc: col(h, "전표번호"),
        bus: col(h, "BusA"),
        type: col(h, "유형"),
        date: col(h, "전기일"),
        key: col(h, "키"),
        amount: col(h, "금액(현지통화)", "금액"),
        clearing: col(h, "반제전표"),
        text: col(h, "텍스트"),
        cust: col(h, "고객"),
        user: col(h, "사용자"),
        commit: col(h, "약정항목"),
      };
      const gl: GlRow[] = body
        .filter((r) => /^\d+$/.test(code(g(r, c.doc))))
        .map((r) => ({
          docNo: code(g(r, c.doc)),
          busArea: code(g(r, c.bus)),
          docType: code(g(r, c.type)),
          postDate: date(g(r, c.date)),
          postKey: code(g(r, c.key)).replace(/^0+(?=\d)/, ""),
          amount: num(g(r, c.amount)),
          clearingDoc: code(g(r, c.clearing)),
          text: code(g(r, c.text)),
          cust: code(g(r, c.cust)),
          user: code(g(r, c.user)),
          commitment: commitment(g(r, c.commit)),
        }));
      return { gl };
    }
    case "deposit": {
      const c = {
        pin: col(h, "PIN코드"),
        wp: col(h, "대표WP"),
        seq: col(h, "차수"),
        doc: col(h, "전표번호"),
        fy: col(h, "회계년도"),
        date: col(h, "전기일"),
        amount: col(h, "입금액"),
        advance: col(h, "선수수탁사업비"),
        mgmt: col(h, "사업관리비"),
        proc: col(h, "처리일자"),
      };
      const deposits: DepositRow[] = body
        .filter((r) => code(g(r, c.doc)))
        .map((r) => ({
          pin: code(g(r, c.pin)),
          wp: code(g(r, c.wp)),
          seq: code(g(r, c.seq)),
          docNo: code(g(r, c.doc)),
          fiscalYear: code(g(r, c.fy)),
          postDate: date(g(r, c.date)),
          amount: num(g(r, c.amount)),
          advance: num(g(r, c.advance)),
          mgmtFee: num(g(r, c.mgmt)),
          procDate: date(g(r, c.proc)),
        }));
      return { deposits };
    }
    case "settle": {
      const c = {
        pin: col(h, "PIN코드"),
        wp: col(h, "대표WP"),
        doc: col(h, "전표번호"),
        date: col(h, "전기일"),
        advance: col(h, "선수수탁사업비(A)"),
        advanceVat: col(h, "사업비예수부가세"),
        mgmt: col(h, "사업관리비"),
        exec: col(h, "집행실적공급가(B)", "집행실적공급가"),
        execVat: col(h, "집행실적부가세"),
        execTotal: col(h, "집행실적"),
        remain: col(h, "잔여사업비"),
        adj: col(h, "실적조정액"),
        interest: col(h, "이자수익"),
        amount: col(h, "정산금액"),
      };
      const settlements: SettleRow[] = body
        .filter((r) => code(g(r, c.doc)))
        .map((r) => ({
          pin: code(g(r, c.pin)),
          wp: code(g(r, c.wp)),
          docNo: code(g(r, c.doc)),
          postDate: date(g(r, c.date)),
          advance: num(g(r, c.advance)),
          advanceVat: num(g(r, c.advanceVat)),
          mgmtFee: num(g(r, c.mgmt)),
          exec: num(g(r, c.exec)),
          execVat: num(g(r, c.execVat)),
          execTotal: num(g(r, c.execTotal)),
          remain: num(g(r, c.remain)),
          execAdj: num(g(r, c.adj)),
          interest: num(g(r, c.interest)),
          settleAmount: num(g(r, c.amount)),
        }));
      return { settlements };
    }
    default:
      return {};
  }
}

const SECTION_RE = /^\d{4}년.*정산$/;

/** 전기 결과 파일(기존 엑셀 또는 이 화면에서 내려받은 파일) 해석 */
export function parsePrior(sheets: Sheets): Prior | null {
  const ledger = sheets["잔여사업비_정리용"];
  if (!ledger) return null;

  const h = findHeader(ledger, (c) => c.includes("대표WP"), 10);
  if (!h) return null;
  const sub = (ledger[h.row + 1] ?? []).map((c) => norm(c));
  const findSub = (p: string, fallback: number, exclude?: string) => {
    const i = sub.findIndex((c) => c.startsWith(p) && !(exclude && c.startsWith(exclude)));
    return i >= 0 ? i : fallback;
  };
  const c = {
    note: col(h, "비고") >= 0 ? col(h, "비고") : 1,
    pin: col(h, "PIN코드"),
    wp: col(h, "대표WP"),
    name: col(h, "사업명"),
    empNo: col(h, "사번"),
    empName: col(h, "담당자명"),
    cust: col(h, "고객코드"),
    custName: col(h, "고객명"),
    tax: col(h, "과세여부"),
    kind: col(h, "수탁구분"),
    L: findSub("선수수탁사업비(", 11),
    M: findSub("사업비예수부가세(", 12),
    Q: findSub("집행실적공급가액(", 16),
    R: findSub("집행실적부가세(", 17),
    S: findSub("집행실적(", 18),
    W: findSub("실적조정(", 22),
  };
  const labelMatch = String(ledger[h.row + 1]?.[c.L] ?? "").match(/\(([^)]+)\)/);

  const rows: PriorRow[] = [];
  let i = h.row + 2;
  for (; i < ledger.length; i++) {
    const r = ledger[i] ?? [];
    if (SECTION_RE.test(norm(r[c.note]))) break;
    const wp = code(r[c.wp]);
    if (!wp) continue;
    rows.push({
      note: code(r[c.note]),
      pin: code(r[c.pin]),
      wp,
      name: code(r[c.name]),
      empNo: code(r[c.empNo]),
      empName: code(r[c.empName]),
      cust: code(r[c.cust]),
      custName: code(r[c.custName]),
      taxType: code(r[c.tax]),
      kind: code(r[c.kind]),
      L: num(r[c.L]),
      M: num(r[c.M]),
      Q: num(r[c.Q]),
      R: num(r[c.R]),
      S: num(r[c.S]),
      W: num(r[c.W]),
    });
  }

  const history: Cell[][] = [];
  const historyKeys = new Set<string>();
  for (; i < ledger.length; i++) {
    const r = ledger[i] ?? [];
    const cells: Cell[] = [];
    for (let j = 1; j <= 28; j++) cells.push(r[j] ?? null);
    history.push(cells);
    const wp = code(r[c.wp]);
    if (wp) historyKeys.add(keyOf(wp, code(r[c.cust])));
  }
  while (history.length && history[history.length - 1].every((x) => x == null || x === "")) history.pop();

  // 총괄표: 마지막 "…기준 수탁사업비(연구원 제외)" 행의 선수수탁사업비·집행실적
  let summary: Prior["summary"];
  for (const r of sheets["총괄표"] ?? []) {
    const j = (r ?? []).findIndex((x) => /기준수탁사업비\(연구원제외\)$/.test(norm(x)));
    if (j >= 0) summary = { C: num(r[j + 1]), D: num(r[j + 2]) };
  }

  // 연구비: "사업PIN" 행의 마지막 "…잔액" 열
  const research: Record<string, number> = {};
  const rs = sheets["연구비"] ?? [];
  for (let k = 0; k < rs.length; k++) {
    const r = rs[k] ?? [];
    const pc = r.findIndex((x) => norm(x) === "사업PIN");
    if (pc < 0) continue;
    let bc = -1;
    r.forEach((x, idx) => {
      if (norm(x).endsWith("잔액")) bc = idx;
    });
    for (let m = k + 1; m < rs.length; m++) {
      const p = code(rs[m]?.[pc]);
      if (!p || p === "합계") break;
      research[p] = num(rs[m]?.[bc]);
    }
    break;
  }

  let centers: Set<string> | undefined;
  const regGrid = sheets["등록된 예산관리센터"];
  if (regGrid) {
    const rh = findHeader(regGrid, (cc) => cc.includes("예산관리센터"));
    if (rh) {
      const ci = col(rh, "예산관리센터");
      centers = new Set(regGrid.slice(rh.row + 1).map((r) => code(r?.[ci])).filter(Boolean));
    }
  }

  const adjustments: Adjustment[] = [];
  const adjGrid = sheets["조정내역"];
  if (adjGrid) {
    const ah = findHeader(adjGrid, (cc) => cc.includes("대표WP") && cc.includes("금액"));
    if (ah) {
      const a = {
        wp: col(ah, "대표WP"),
        cust: col(ah, "고객코드"),
        col: col(ah, "열"),
        amount: col(ah, "금액"),
        kind: col(ah, "구분"),
        memo: col(ah, "메모"),
      };
      for (const r of adjGrid.slice(ah.row + 1)) {
        const wp = code(r?.[a.wp]);
        const cl = code(r?.[a.col]).split(/\s/)[0] as AdjustableCol;
        if (!wp || !(cl in ADJUSTABLE_LABEL)) continue;
        adjustments.push({
          id: uid(),
          wp,
          cust: code(r?.[a.cust]),
          col: cl,
          amount: num(r?.[a.amount]),
          kind: code(r?.[a.kind]).includes("단수") ? "rounding" : "manual",
          memo: code(r?.[a.memo]),
        });
      }
    }
  }

  const saved = sheets["설정"] ? settingsFromGrid(sheets["설정"]) : undefined;

  return {
    label: labelMatch ? labelMatch[1] : "",
    rows,
    history,
    historyKeys,
    summary,
    research,
    centers,
    adjustments,
    settings: saved?.settings,
    version: saved?.version,
  };
}

export interface ParsedFile {
  name: string;
  sheets: { sheet: string; kind: FileKind; rows: number }[];
  data: Partial<Inputs>;
  unknown: string[];
}

/** 업로드한 통합문서 하나를 해석. 정리용 시트가 있으면 전기 결과 파일로 본다. */
export function parseWorkbook(name: string, sheets: Sheets): ParsedFile {
  const out: ParsedFile = { name, sheets: [], data: {}, unknown: [] };
  const prior = parsePrior(sheets);
  if (prior) {
    out.data.prior = prior;
    out.sheets.push({ sheet: "잔여사업비_정리용", kind: "prior", rows: prior.rows.length });
    return out;
  }
  for (const [sheet, grid] of Object.entries(sheets)) {
    const d = detectKind(grid);
    if (!d) {
      if (grid.some((r) => r?.some((c) => c != null && c !== ""))) out.unknown.push(sheet);
      continue;
    }
    const parsed = parseSheet(d.kind, grid, d.header);
    for (const [k, v] of Object.entries(parsed) as [keyof Inputs, unknown[]][]) {
      const prev = (out.data[k] as unknown[] | undefined) ?? [];
      (out.data as Record<string, unknown>)[k] = prev.concat(v);
      out.sheets.push({ sheet, kind: d.kind, rows: v.length });
    }
  }
  return out;
}

/** 여러 파일의 해석 결과를 합침 */
export function mergeInputs(files: ParsedFile[]): { inputs: Inputs; kinds: Set<FileKind> } {
  const inputs: Inputs = { raw: [], reg: [], master: [], r142: [], r47: [], gl: [], deposits: [], settlements: [] };
  const kinds = new Set<FileKind>();
  for (const f of files) {
    for (const s of f.sheets) kinds.add(s.kind);
    for (const [k, v] of Object.entries(f.data)) {
      if (k === "prior") inputs.prior = v as Prior;
      else (inputs as unknown as Record<string, unknown[]>)[k] = (inputs as unknown as Record<string, unknown[]>)[k].concat(v as unknown[]);
    }
  }
  return { inputs, kinds };
}
