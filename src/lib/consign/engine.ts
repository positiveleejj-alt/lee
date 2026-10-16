import type {
  Action,
  AmountCol,
  Adjustment,
  CenterRow,
  Check,
  DiffRow,
  GlClassified,
  GlGroup,
  Inputs,
  LedgerRow,
  Options,
  PriorRow,
  RawRow,
  ResearchRow,
  Result,
  Suggestion,
  SummaryLine,
  WpCheckRow,
} from "./types";
import { AMOUNT_COLS } from "./types";
import { fmt, groupSum, keyOf, sum, uid } from "./util";

const zero = (): Record<AmountCol, number> =>
  Object.fromEntries(AMOUNT_COLS.map((c) => [c, 0])) as Record<AmountCol, number>;

function totalOf(rows: LedgerRow[]) {
  const t = zero();
  for (const r of rows) for (const c of AMOUNT_COLS) t[c] += r.v[c];
  return t;
}

/** 세세항 코드: "기타수탁사업[576]" → "576" */
export const subItemOf47 = (label: string) => label.match(/\[(\d+)\]\s*$/)?.[1] ?? "";
/** 세목코드 6~8번째 자리 = 세세항 (엑셀 MID(A,6,3)) */
export const subItemOf142 = (itemCode: string) => itemCode.slice(5, 8);

export function compute(inputs: Inputs, options: Options): Result {
  const { settings } = options;
  const warnings: string[] = [];
  const actions: Action[] = [];
  const research = new Set(settings.researchPins);
  const excluded = new Set(settings.excludedWps);
  const prior = inputs.prior;

  /* ── 1. 시스템로우데이터 분리 ───────────────────────────── */
  const rawMain = inputs.raw.filter((r) => !research.has(r.pin));
  const rawResearch = inputs.raw.filter((r) => research.has(r.pin));
  const rawByKey = new Map<string, RawRow[]>();
  for (const r of rawMain) {
    const k = keyOf(r.wp, r.cust);
    rawByKey.set(k, [...(rawByKey.get(k) ?? []), r]);
  }
  const sumRaw = (k: string, f: (r: RawRow) => number) => sum(rawByKey.get(k) ?? [], f);
  const isSettled = (k: string) => (rawByKey.get(k) ?? []).some((r) => r.settled);

  const priorByKey = new Map<string, PriorRow>();
  for (const p of prior?.rows ?? []) priorByKey.set(keyOf(p.wp, p.cust), p);

  /* ── 2. 미정산 / 당기 정산 구분 (전기 자료와 대표WP·고객코드 비교) ── */
  const unsettledKeys: string[] = [];
  const settledNowKeys: string[] = [];
  const seen = new Set<string>();
  for (const p of prior?.rows ?? []) {
    const k = keyOf(p.wp, p.cust);
    if (seen.has(k)) continue;
    seen.add(k);
    if (!rawByKey.has(k)) {
      warnings.push(`전기 미정산 사업이 이번 시스템로우데이터에 없습니다: ${p.wp} / ${p.cust} ${p.name}`);
      continue;
    }
    (isSettled(k) ? settledNowKeys : unsettledKeys).push(k);
  }
  for (const r of rawMain) {
    const k = keyOf(r.wp, r.cust);
    if (seen.has(k)) continue;
    seen.add(k);
    if (!isSettled(k)) unsettledKeys.push(k);
    else if (prior && !prior.historyKeys.has(k) && !excluded.has(r.wp)) {
      warnings.push(
        `전기 자료에 없는데 정산 완료로 표시된 사업이 있습니다(신규 사업 아님, 확인 필요): ${r.wp} / ${r.cust} ${r.name}`,
      );
    }
  }

  /* ── 3. 142레포트 정리 · 등록된 예산관리센터 실적 ─────────── */
  const r142Dropped = inputs.r142.filter((r) => r.assigned === 0);
  for (const r of r142Dropped.filter((x) => x.exec !== 0)) {
    warnings.push(`배정예산이 0인데 집행실적이 있는 142레포트 행: ${r.center} ${fmt(r.exec)}원`);
  }
  const r142 = inputs.r142
    .filter((r) => r.assigned !== 0)
    .map((r) => ({ ...r, subItem: subItemOf142(r.itemCode), pin: r.center.slice(0, 3) }));
  const execByCenter = groupSum(r142, (r) => r.center, (r) => r.exec);

  const priorCenters = prior?.centers;
  const centers: CenterRow[] = inputs.reg.map((r) => ({
    ...r,
    exec: execByCenter.get(r.center) ?? 0,
    excluded: excluded.has(r.wp),
    research: research.has(r.pin),
    isNewCenter: priorCenters ? !priorCenters.has(r.center) : false,
    isNewProject: prior ? !priorByKey.has(keyOf(r.wp, r.cust)) && !prior.historyKeys.has(keyOf(r.wp, r.cust)) : false,
  }));
  const budgetExecByKey = groupSum(centers, (c) => keyOf(c.wp, c.cust), (c) => c.exec);

  /* ── 4. 정리용 행 계산 ─────────────────────────────────── */
  const adjByKey = new Map<string, Adjustment[]>();
  for (const a of options.adjustments) {
    const k = keyOf(a.wp.trim(), a.cust.trim());
    adjByKey.set(k, [...(adjByKey.get(k) ?? []), a]);
  }
  const usedAdj = new Set<string>();

  const build = (k: string, isNew: boolean): LedgerRow => {
    const rs = rawByKey.get(k) ?? [];
    const head = rs[0];
    const p = priorByKey.get(k);
    const v = zero();
    v.L = sumRaw(k, (r) => r.advance);
    v.M = sumRaw(k, (r) => r.advanceVat);
    v.N = p?.L ?? 0;
    v.O = p?.M ?? 0;
    v.Q = sumRaw(k, (r) => r.exec);
    v.R = sumRaw(k, (r) => r.execVat);
    v.T = p?.Q ?? 0;
    v.U = p?.S ?? 0;
    v.W = sumRaw(k, (r) => r.execAdj);
    v.X = p?.W ?? 0;
    v.Z = budgetExecByKey.get(k) ?? 0;
    v.AB = sumRaw(k, (r) => r.execSplit);

    const adjusted: LedgerRow["adjusted"] = {};
    let dP = 0;
    for (const a of adjByKey.get(k) ?? []) {
      usedAdj.add(a.id);
      if (a.col === "P") dP += a.amount;
      else v[a.col] += a.amount;
      adjusted[a.col] = { kind: a.kind, memo: a.memo };
    }
    v.P = v.L - v.N + dP;
    v.S = v.Q + v.R;
    v.V = v.S - v.U;
    v.Y = v.W - v.X;
    v.AA = v.V - v.Y - v.Z;
    v.AC = v.L - v.Q;

    return {
      key: k,
      note: isNew ? "신규" : "",
      pin: head?.pin ?? p?.pin ?? "",
      wp: head?.wp ?? p?.wp ?? "",
      name: head?.name ?? p?.name ?? "",
      empNo: head?.empNo ?? p?.empNo ?? "",
      empName: head?.empName ?? p?.empName ?? "",
      cust: head?.cust ?? p?.cust ?? "",
      custName: head?.custName ?? p?.custName ?? "",
      taxType: head?.taxType ?? p?.taxType ?? "",
      kind: head?.kind ?? p?.kind ?? "",
      isNew,
      v,
      adjusted,
    };
  };

  const unsettled = unsettledKeys.map((k) => build(k, !!prior && !priorByKey.has(k)));
  // 당기 정산 사업은 정산현황의 확정 집행실적(공급가액·부가세)을 쓴다
  const settleByWp = new Map<string, { exec: number; execVat: number }>();
  for (const st of inputs.settlements) {
    const prev = settleByWp.get(st.wp) ?? { exec: 0, execVat: 0 };
    settleByWp.set(st.wp, { exec: prev.exec + st.exec, execVat: prev.execVat + st.execVat });
  }
  const settledWpCount = groupSum(settledNowKeys, (k) => k.split("|")[0], () => 1);
  const settledNow = settledNowKeys.map((k) => {
    const row = build(k, false);
    const st = settleByWp.get(row.wp);
    if (st && settledWpCount.get(row.wp) === 1 && (st.exec !== row.v.Q || st.execVat !== row.v.R)) {
      row.v.Q = st.exec;
      row.v.R = st.execVat;
      row.v.S = row.v.Q + row.v.R;
      row.v.V = row.v.S - row.v.U;
      row.v.AA = row.v.V - row.v.Y - row.v.Z;
      row.v.AC = row.v.L - row.v.Q;
      row.note = "정산현황 기준";
    }
    return row;
  });
  for (const a of options.adjustments) {
    if (!usedAdj.has(a.id)) warnings.push(`조정 대상 사업을 찾지 못했습니다: ${a.wp} / ${a.cust} (${a.col}열 ${fmt(a.amount)}원)`);
  }
  const totals = {
    unsettled: totalOf(unsettled),
    settledNow: totalOf(settledNow),
    all: totalOf([...unsettled, ...settledNow]),
  };

  /* ── 5. 47레포트 ↔ 142레포트 (차이 시트) ─────────────────── */
  const exec142BySub = groupSum(r142, (r) => r.subItem, (r) => r.exec);
  const pinBySub = new Map<string, string>();
  for (const r of r142) if (!pinBySub.has(r.subItem)) pinBySub.set(r.subItem, r.pin);
  const diffs: DiffRow[] = [];
  const subs47 = new Set<string>();
  for (const r of inputs.r47) {
    const sc = subItemOf47(r.seseHang);
    if (!sc) continue;
    const isResearch = sc in settings.researchSubItems;
    const prev = diffs.find((d) => d.code === sc);
    if (prev) {
      prev.r47 += r.exec;
      prev.diff = prev.r47 - prev.r142;
      continue;
    }
    subs47.add(sc);
    const b = isResearch ? 0 : exec142BySub.get(sc) ?? 0;
    diffs.push({
      code: sc,
      label: r.seseHang,
      pin: isResearch ? settings.researchSubItems[sc] : pinBySub.get(sc) ?? "",
      r47: r.exec,
      r142: b,
      diff: isResearch ? 0 : r.exec - b,
      research: isResearch,
    });
  }
  for (const [sc, v] of exec142BySub) {
    if (!subs47.has(sc) && v !== 0 && !(sc in settings.researchSubItems)) {
      // 수탁공사 세항 밖의 세세항(국고 사업과 함께 쓰는 예산 등) — 참고용으로만 표시
      diffs.push({ code: sc, label: `(수탁공사 세항 외)[${sc}]`, pin: pinBySub.get(sc) ?? "", r47: 0, r142: v, diff: 0, research: false, outside: true });
    }
  }

  /* ── 6. 원장(21119002) 분류 ─────────────────────────────── */
  const depByDoc = new Map<string, typeof inputs.deposits>();
  for (const d of inputs.deposits) depByDoc.set(d.docNo, [...(depByDoc.get(d.docNo) ?? []), d]);
  const setByDoc = new Map<string, typeof inputs.settlements>();
  for (const s of inputs.settlements) setByDoc.set(s.docNo, [...(setByDoc.get(s.docNo) ?? []), s]);

  // 같은 반제전표로 묶여 합계가 0인 행 = 기간 내 역분개 → 제외
  const clearingSum = groupSum(inputs.gl.filter((g) => g.clearingDoc), (g) => g.clearingDoc, (g) => g.amount);
  const reversed = new Set(
    [...clearingSum].filter(([doc, s]) => s === 0 && inputs.gl.filter((g) => g.clearingDoc === doc).length > 1).map(([d]) => d),
  );

  const commit = settings.depositCommitment.replace(/^0+/, "");
  const gl: GlClassified[] = inputs.gl.map((g) => {
    const dep = depByDoc.get(g.docNo)?.[0];
    const st = setByDoc.get(g.docNo)?.[0];
    const pin = st?.pin ?? dep?.pin ?? "";
    const wp = st?.wp ?? dep?.wp ?? "";
    let group: GlGroup;
    let systemAmount: number | null = null;
    if (g.clearingDoc && reversed.has(g.clearingDoc)) group = "reversed";
    else if (g.commitment !== commit) group = "offset";
    else if (excluded.has(wp)) group = "excluded";
    else if (st) {
      group = research.has(pin) ? "researchRefund" : "refund";
      systemAmount = sum(setByDoc.get(g.docNo) ?? [], (s) => s.settleAmount);
    } else {
      group = research.has(pin) ? "researchDeposit" : "deposit";
      systemAmount = dep ? sum(depByDoc.get(g.docNo) ?? [], (d) => d.advance) : null;
    }
    return { ...g, group, pin, wp, systemAmount };
  });
  const glTotals = Object.fromEntries(
    (["deposit", "refund", "researchDeposit", "researchRefund", "excluded", "offset", "reversed"] as GlGroup[]).map((k) => [
      k,
      sum(gl.filter((g) => g.group === k), (g) => g.amount),
    ]),
  ) as Record<GlGroup, number>;
  for (const g of gl.filter((x) => x.group === "deposit" && x.systemAmount == null)) {
    actions.push({
      category: "원장 미매칭",
      tcode: "ZRFIGL0058",
      target: `전표 ${g.docNo}`,
      detail: `원장 입금이 입금현황에 없습니다 (${g.postDate} ${g.text})`,
      amount: -g.amount,
    });
  }

  /* ── 7. 대표WP별 입금 검증 ──────────────────────────────── */
  const inPeriod = (d: string) => (!options.periodStart || d >= options.periodStart) && (!options.periodEnd || d <= options.periodEnd);
  const deposits = inputs.deposits.filter((d) => inPeriod(d.postDate) && d.advance !== 0 && !research.has(d.pin));
  const depByWp = groupSum(deposits, (d) => d.wp, (d) => d.advance);
  const rowsAll = [...unsettled, ...settledNow];
  const calcByWp = groupSum(rowsAll, (r) => r.wp, (r) => r.v.P + (r.v.M - r.v.O));
  const wpChecks: WpCheckRow[] = [...new Set([...depByWp.keys(), ...calcByWp.keys()])]
    .map((wp) => {
      const deposit = depByWp.get(wp) ?? 0;
      const calc = calcByWp.get(wp) ?? 0;
      return { wp, deposit, calc, diff: deposit - calc };
    })
    .filter((r) => r.deposit !== 0 || r.calc !== 0);

  const suggestions: Suggestion[] = [];
  for (const w of wpChecks.filter((x) => x.diff !== 0)) {
    const rows = rowsAll.filter((r) => r.wp === w.wp);
    if (Math.abs(w.diff) <= settings.roundingLimit && rows.length) {
      actions.push({
        category: "입금전표 점검",
        target: w.wp,
        detail: `단수 차이 ${fmt(w.diff)}원 — 입금(+)반환(-) 열 수기 수정(노란색) 제안이 있습니다`,
        amount: w.diff,
      });
      suggestions.push({
        id: `round-${w.wp}`,
        reason: `대표WP ${w.wp} 단수 차이 ${fmt(w.diff)}원 → 입금(+)반환(-) 조정`,
        adjustments: [{ id: uid(), wp: rows[0].wp, cust: rows[0].cust, col: "P", amount: w.diff, kind: "rounding", memo: "단수 차이" }],
      });
      continue;
    }
    actions.push({
      category: "입금전표 점검",
      tcode: "ZRFIGL0058",
      target: w.wp,
      detail: `입금현황 ${fmt(w.deposit)} ↔ 계산 ${fmt(w.calc)}: 입금전표 누락·중복·오류 확인`,
      amount: w.diff,
    });
    // 당기 입금이 전혀 없는데 선수수탁사업비가 바뀐 경우 → 전기 수기 수정분 이월 (P=0 맞춤)
    if (w.deposit === 0) {
      const adj: Adjustment[] = [];
      for (const r of rows) {
        if (r.v.P !== 0) adj.push({ id: uid(), wp: r.wp, cust: r.cust, col: "L", amount: -r.v.P, kind: "manual", memo: "당기 입금 없음 — 전기 수기 수정분 반영" });
        if (r.v.M - r.v.O !== 0) adj.push({ id: uid(), wp: r.wp, cust: r.cust, col: "M", amount: -(r.v.M - r.v.O), kind: "manual", memo: "당기 입금 없음 — 전기 수기 수정분 반영" });
      }
      if (adj.length) suggestions.push({ id: `carry-${w.wp}`, reason: `대표WP ${w.wp}: 당기 입금이 없는데 선수수탁사업비가 변동 → 입금(+)반환(-)이 0이 되도록 조정`, adjustments: adj });
    }
  }
  // 전기 조정내역 이월 제안
  if (prior?.adjustments.length) {
    const exists = new Set(options.adjustments.map((a) => `${a.wp}|${a.cust}|${a.col}|${a.amount}`));
    const carry = prior.adjustments.filter((a) => ["L", "M"].includes(a.col) && !exists.has(`${a.wp}|${a.cust}|${a.col}|${a.amount}`));
    if (carry.length) suggestions.unshift({ id: "prior-adj", reason: `전기 결과 파일의 수기 조정 ${carry.length}건 다시 적용`, adjustments: carry.map((a) => ({ ...a, id: uid() })) });
  }

  /* ── 8. 연구수탁사업비 ──────────────────────────────────── */
  const researchRows: ResearchRow[] = settings.researchPins.map((pin) => {
    const subs = Object.entries(settings.researchSubItems).filter(([, p]) => p === pin).map(([s]) => s);
    const label = inputs.r47.find((r) => subs.includes(subItemOf47(r.seseHang)))?.seseHang ?? `PIN ${pin}`;
    const priorBal = prior?.research[pin] ?? 0;
    const deposit = 0 - sum(gl.filter((g) => g.group === "researchDeposit" && g.pin === pin), (g) => g.amount) || 0;
    const exec = sum(inputs.r47.filter((r) => subs.includes(subItemOf47(r.seseHang))), (r) => r.exec);
    const refund = sum(gl.filter((g) => g.group === "researchRefund" && g.pin === pin), (g) => g.amount);
    return { pin, label, prior: priorBal, deposit, exec, refund, balance: priorBal + deposit - exec - refund };
  });
  if (!rawResearch.length && inputs.raw.length) warnings.push("시스템로우데이터에 연구원 PIN 사업이 없습니다. 설정의 연구원 PIN을 확인하세요.");

  /* ── 9. 총괄표 ─────────────────────────────────────────── */
  const fixC = sum(options.errorFixes.filter((f) => f.side === "C"), (f) => f.amount);
  const fixD = sum(options.errorFixes.filter((f) => f.side === "D"), (f) => f.amount);
  const priorUnsettledC = sum(prior?.rows ?? [], (r) => r.L);
  const priorUnsettledD = sum(prior?.rows ?? [], (r) => r.Q);
  const C4 = prior?.summary?.C ?? priorUnsettledC;
  const D4 = prior?.summary?.D ?? priorUnsettledD;
  const C6 = totals.all.P;
  const D7 = totals.all.Q - totals.all.T;
  const C8 = -totals.settledNow.AC;
  const C9 = C4 + fixC + C6 + C8;
  const D9 = D4 + fixD + D7;
  const rPrior = sum(researchRows, (r) => r.prior);
  const rDep = sum(researchRows, (r) => r.deposit);
  const rExec = sum(researchRows, (r) => r.exec);
  const rRef = sum(researchRows, (r) => r.refund);
  const C14 = C9 + rPrior + rDep - rRef;
  const D14 = D9 + rExec;
  const L = options.label;
  const PL = options.priorLabel || "전기말";
  const summary: SummaryLine[] = [
    { label: `${PL} 기준 수탁사업비(연구원 제외)`, C: C4, D: D4, E: C4 - D4 },
    { label: `${PL} 기준 오류 수정`, C: fixC, D: fixD, E: fixC - fixD },
    { label: "사업비 입금", C: C6, D: null, E: C6 },
    { label: "사업비 집행", C: null, D: D7, E: -D7 },
    { label: "사업비 정산 반납", C: C8, D: null, E: C8 },
    { label: `${L} 기준 수탁사업비(연구원 제외)`, C: C9, D: D9, E: C9 - D9 },
    { label: `${PL} 기준 수탁사업비 잔액(연구원)`, C: rPrior, D: null, E: rPrior },
    { label: "사업비 입금(연구원)", C: rDep, D: null, E: rDep },
    { label: "사업비 집행(연구원)", C: null, D: rExec, E: -rExec },
    { label: "사업비 정산 반납(연구원)", C: -rRef || 0, D: null, E: -rRef || 0 },
    { label: `${L} 기준 수탁사업비(연구원 포함)`, C: C14, D: D14, E: C14 - D14 },
  ];
  const fsDiff = options.fsBalance != null ? options.fsBalance - (C14 - D14) : null;

  /* ── 10. 검증 ──────────────────────────────────────────── */
  
  const unsettledSet = new Set(unsettledKeys);
  const rawUnsettled = rawMain.filter((r) => unsettledSet.has(keyOf(r.wp, r.cust)));
  const adjSum = (col: string) =>
    sum(options.adjustments.filter((a) => a.col === col && unsettledSet.has(keyOf(a.wp.trim(), a.cust.trim()))), (a) => a.amount);
  const subNonResearch = (s: string) => !(s in settings.researchSubItems);
  const checks: Check[] = [
    { label: "선수수탁사업비 합계 = 시스템로우데이터(미정산) + 수기 조정", expected: sum(rawUnsettled, (r) => r.advance) + adjSum("L"), actual: totals.unsettled.L, ok: false },
    { label: "사업비예수부가세 합계 = 시스템로우데이터(미정산) + 수기 조정", expected: sum(rawUnsettled, (r) => r.advanceVat) + adjSum("M"), actual: totals.unsettled.M, ok: false },
    { label: "집행실적공급가액 합계 = 시스템로우데이터(미정산) + 수기 조정", expected: sum(rawUnsettled, (r) => r.exec) + adjSum("Q"), actual: totals.unsettled.Q, ok: false },
    { label: "47레포트 = 142레포트 (세세항별 차이 없음)", expected: 0, actual: sum(diffs, (d) => Math.abs(d.diff)), ok: false },
    {
      label: "47레포트 합계 = 142레포트(연구원 제외) + 연구원 세세항",
      expected: sum(inputs.r47, (r) => r.exec),
      actual: sum(r142.filter((r) => subNonResearch(r.subItem) && subs47.has(r.subItem)), (r) => r.exec) + sum(diffs.filter((d) => d.research), (d) => d.r47),
      ok: false,
    },
    { label: "당기 실적 − 당기 실적조정 = 예산집행실적 (사업별 차이 없음)", expected: 0, actual: sum(rowsAll, (r) => Math.abs(r.v.AA)), ok: false },
    { label: "입금(+)반환(-) 합계 = 원장 입금·반환 (연구원·정산 예외 제외)", expected: -glTotals.deposit, actual: totals.all.P, ok: false },
    { label: "당기 정산 잔여사업비 = 원장 정산 반납", expected: glTotals.refund, actual: totals.settledNow.AC, ok: false },
    { label: "연구원 입금 = 원장 연구원 입금", expected: -glTotals.researchDeposit, actual: rDep, ok: false },
    { label: "총괄표 수탁사업자금(연구원 제외) = 미정산 잔여사업비 합계", expected: totals.unsettled.AC, actual: C9 - D9, ok: false },
    { label: "총괄표 수탁사업자금(연구원 포함) = 배포용 잔여사업비 + 연구원 잔액", expected: totals.unsettled.AC + sum(researchRows, (r) => r.balance), actual: C14 - D14, ok: false },
  ];
  if (prior?.summary) {
    checks.push({
      label: "전기 총괄표 수탁사업자금 = 전기 미정산 잔여사업비 합계 (+ 오류 수정)",
      expected: priorUnsettledC - priorUnsettledD,
      actual: C4 - D4 + fixC - fixD,
      ok: false,
      note: "차이가 나면 전기 오류 수정 금액을 입력하세요",
    });
  }
  for (const c of checks) c.ok = c.expected === c.actual;

  /* ── 11. 조치 목록 ─────────────────────────────────────── */
  // 매뉴얼 1.다: 신규 예산관리센터 전체를 실적 배치 (정산 완료 예외 사업 제외, 센터당 한 번)
  const batched = new Set<string>();
  for (const c of centers.filter((x) => x.isNewCenter && !x.excluded)) {
    if (batched.has(c.center)) continue;
    batched.add(c.center);
    actions.push({
      category: "실적배치",
      tcode: "ZRFIGL0058B",
      target: c.center,
      detail: `신규 예산관리센터 (${c.wp} ${c.desc}) — 개별실행으로 실적 배치`,
    });
  }
  for (const d of diffs.filter((x) => x.diff !== 0)) {
    actions.push({
      category: "예산관리센터 등록",
      tcode: d.pin && ["154", "155", "179"].includes(d.pin) ? "KJH3 → ZRCOCC0142 → ZRFIGL0057" : "ZRFIGL0057",
      target: `세세항 ${d.code} (PIN ${d.pin || "?"})`,
      detail: `${d.label}: 47레포트 ${fmt(d.r47)} ↔ 142레포트 ${fmt(d.r142)} — 미등록 예산관리센터 확인 후 등록·실적 배치`,
      amount: d.diff,
    });
  }
  for (const r of rowsAll.filter((x) => x.v.AA !== 0)) {
    actions.push({
      category: "예산집행실적 차이",
      tcode: "ZRFIGL0058 현황조회 → ZRFIGL0057",
      target: `${r.wp} / ${r.cust}`,
      detail: `${r.name}: 당기 실적 ${fmt(r.v.V)} − 실적조정 ${fmt(r.v.Y)} ↔ 예산집행실적 ${fmt(r.v.Z)}${r.v.AA > 0 ? " (예산집행 부족 → 실적 배치 확인)" : ""}`,
      amount: r.v.AA,
    });
  }
  for (const r of unsettled.filter((x) => x.v.AC < 0)) {
    actions.push({
      category: "사유 요청",
      target: `${r.wp} / ${r.cust}`,
      detail: `${r.name} (${r.custName}): 집행실적이 선수수탁사업비보다 많음 — 소관부서에 사유 요청`,
      amount: r.v.AC,
    });
  }
  for (const w of warnings) actions.push({ category: "자료 확인", target: "", detail: w });

  const dept = new Map<string, string>();
  for (const m of inputs.master) if (m.dept && !dept.has(m.wp)) dept.set(m.wp, m.dept);

  return {
    options,
    unsettled,
    settledNow,
    totals,
    centers,
    r142,
    r142Dropped,
    diffs,
    gl,
    glTotals,
    wpChecks,
    research: researchRows,
    summary,
    fsDiff,
    checks,
    actions,
    suggestions,
    warnings,
    dept,
  };
}

