"use client";

import { useMemo, useState } from "react";
import { fmtAmount } from "@/lib/format";
import type { Action, ActionCategory, AmountCol, LedgerRow, Result } from "@/lib/consign/types";

const TABS = ["요약", "조치 목록", "정리용", "배포용", "47↔142 차이", "입금 검증", "신규 예산관리센터"] as const;
type Tab = (typeof TABS)[number];

const Amt = ({ v, strong }: { v: number | null; strong?: boolean }) => (
  <td className={`num ${v != null && v < 0 ? "text-red-600" : ""} ${strong ? "font-semibold" : ""}`}>{v == null ? "" : fmtAmount(v)}</td>
);

export function ResultTabs({ result, onAdjust }: { result: Result; onAdjust: (wp: string, cust: string) => void }) {
  const [tab, setTab] = useState<Tab>("요약");
  const newCenters = result.centers.filter((c) => c.isNewCenter && !c.excluded);
  const counts: Partial<Record<Tab, number>> = {
    "조치 목록": result.actions.length,
    "47↔142 차이": result.diffs.filter((d) => d.diff !== 0).length,
    "입금 검증": result.wpChecks.filter((w) => w.diff !== 0).length,
    "신규 예산관리센터": new Set(newCenters.map((c) => c.center)).size,
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1 border-b border-slate-200 px-3 pt-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`-mb-px rounded-t-md border px-3 py-1.5 text-sm ${
              tab === t ? "border-slate-200 border-b-white bg-white font-semibold text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t}
            {counts[t] ? <span className="ml-1 badge bg-amber-100 text-amber-800">{counts[t]}</span> : null}
          </button>
        ))}
      </div>
      <div className="p-4">
        {tab === "요약" && <Summary result={result} />}
        {tab === "조치 목록" && <Actions actions={result.actions} />}
        {tab === "정리용" && <Ledger result={result} onAdjust={onAdjust} />}
        {tab === "배포용" && <Distribution result={result} />}
        {tab === "47↔142 차이" && <Diffs result={result} />}
        {tab === "입금 검증" && <WpChecks result={result} />}
        {tab === "신규 예산관리센터" && (
          <div className="overflow-x-auto">
            <p className="mb-2 text-sm text-slate-600">
              전기 자료에 없던 예산관리센터입니다. SAP <b>ZRFIGL0058B 수탁사업 실적 배치</b>에서 &lsquo;개별실행&rsquo;으로 실적을 배치한 뒤 142레포트를 다시 받으세요.
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>예산관리센터</th>
                  <th>PIN</th>
                  <th>대표WP</th>
                  <th>고객코드</th>
                  <th>내역</th>
                  <th>등록일</th>
                  <th className="text-right">당기 집행실적</th>
                </tr>
              </thead>
              <tbody>
                {newCenters.map((c) => (
                  <tr key={c.center + c.wp}>
                    <td className="font-mono">{c.center}</td>
                    <td>{c.pin}</td>
                    <td className="font-mono">{c.wp}</td>
                    <td>{c.cust}</td>
                    <td>{c.desc}</td>
                    <td>{c.regDate}</td>
                    <Amt v={c.exec} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Summary({ result }: { result: Result }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="overflow-x-auto">
        <h3 className="mb-2 text-sm font-semibold text-slate-800">총괄표</h3>
        <table className="table">
          <thead>
            <tr>
              <th>구분</th>
              <th className="text-right">선수수탁사업비(a)</th>
              <th className="text-right">집행실적공급가액(b)</th>
              <th className="text-right">수탁사업자금(a-b)</th>
            </tr>
          </thead>
          <tbody>
            {result.summary.map((s) => {
              const strong = s.label.startsWith(result.options.label);
              return (
                <tr key={s.label} className={strong ? "bg-slate-50" : ""}>
                  <td className={strong ? "font-semibold" : ""}>{s.label}</td>
                  <Amt v={s.C} strong={strong} />
                  <Amt v={s.D} strong={strong} />
                  <Amt v={s.E} strong={strong} />
                </tr>
              );
            })}
            {result.fsDiff != null && (
              <tr>
                <td>재무제표상 금액과의 차이</td>
                <td />
                <td />
                <Amt v={result.fsDiff} strong />
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-500">
          미정산 {result.unsettled.length}건 (신규 {result.unsettled.filter((r) => r.isNew).length}건) · 당기 정산 {result.settledNow.length}건
        </p>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-800">검증</h3>
        <ul className="space-y-1.5">
          {result.checks.map((c) => (
            <li key={c.label} className={`rounded-md border px-3 py-2 text-sm ${c.ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
              <div className="flex items-start gap-2">
                <span>{c.ok ? "✅" : "❌"}</span>
                <div className="min-w-0 flex-1">
                  <div className={c.ok ? "text-emerald-900" : "text-red-900"}>{c.label}</div>
                  {!c.ok && (
                    <div className="mt-0.5 font-mono text-xs text-red-700">
                      기대 {fmtAmount(c.expected)} / 계산 {fmtAmount(c.actual)} / 차이 {fmtAmount(c.actual - c.expected)}
                      {c.note && <span className="ml-2 font-sans">— {c.note}</span>}
                    </div>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {result.research.length > 0 && (
          <>
            <h3 className="mt-5 mb-2 text-sm font-semibold text-slate-800">연구수탁사업비</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>PIN</th>
                  <th className="text-right">전기 잔액</th>
                  <th className="text-right">입금</th>
                  <th className="text-right">집행</th>
                  <th className="text-right">반납</th>
                  <th className="text-right">당기 잔액</th>
                </tr>
              </thead>
              <tbody>
                {result.research.map((r) => (
                  <tr key={r.pin}>
                    <td title={r.label}>{r.pin}</td>
                    <Amt v={r.prior} />
                    <Amt v={r.deposit} />
                    <Amt v={r.exec} />
                    <Amt v={r.refund} />
                    <Amt v={r.balance} strong />
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

const CATEGORY_ORDER: ActionCategory[] = ["자료 확인", "예산관리센터 등록", "실적배치", "예산집행실적 차이", "입금전표 점검", "원장 미매칭", "사유 요청"];

function Actions({ actions }: { actions: Action[] }) {
  if (!actions.length) return <p className="py-6 text-center text-sm text-emerald-700">조치할 항목이 없습니다.</p>;
  const groups = CATEGORY_ORDER.map((c) => [c, actions.filter((a) => a.category === c)] as const).filter(([, a]) => a.length);
  return (
    <div className="space-y-5">
      {groups.map(([cat, list]) => (
        <div key={cat}>
          <h3 className="mb-1.5 text-sm font-semibold text-slate-800">
            {cat} <span className="badge bg-slate-100 text-slate-600">{list.length}</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-56">대상</th>
                  <th>내용</th>
                  <th className="w-52">SAP 화면</th>
                  <th className="w-40 text-right">금액</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a, i) => (
                  <tr key={i}>
                    <td className="font-mono text-xs">{a.target}</td>
                    <td>{a.detail}</td>
                    <td className="text-xs text-slate-500">{a.tcode}</td>
                    <Amt v={a.amount ?? null} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

const LEDGER_VIEW: [AmountCol, string][] = [
  ["L", "선수수탁사업비"],
  ["M", "예수부가세"],
  ["N", "선수(전기)"],
  ["P", "입금(+)반환(-)"],
  ["Q", "집행공급가액"],
  ["T", "집행(전기)"],
  ["V", "당기 실적"],
  ["Y", "실적조정 증감"],
  ["Z", "예산집행실적"],
  ["AA", "차이"],
  ["AC", "잔여사업비"],
];

function Ledger({ result, onAdjust }: { result: Result; onAdjust: (wp: string, cust: string) => void }) {
  const [q, setQ] = useState("");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const filter = (rows: LedgerRow[]) =>
    rows.filter(
      (r) =>
        (!q || `${r.wp} ${r.name} ${r.custName} ${r.cust} ${r.pin}`.toLowerCase().includes(q.toLowerCase())) &&
        (!onlyIssues || r.v.AA !== 0 || r.v.AC < 0 || Object.keys(r.adjusted).length > 0 || r.isNew),
    );
  const section = (title: string, rows: LedgerRow[], total: Record<AmountCol, number>) => (
    <>
      <tr>
        <td colSpan={LEDGER_VIEW.length + 4} className="bg-slate-100 text-xs font-semibold text-slate-600">
          {title} ({rows.length}건)
        </td>
      </tr>
      {rows.map((r) => (
        <tr key={r.key} className="hover:bg-slate-50">
          <td className="text-xs">{r.note && <span className="badge bg-sky-100 text-sky-800">{r.note}</span>}</td>
          <td className="font-mono text-xs">{r.wp}</td>
          <td className="max-w-72 truncate" title={`${r.name} / ${r.custName} (${r.cust})`}>
            {r.name}
            <div className="truncate text-xs text-slate-500">
              {r.custName} · {r.taxType}
            </div>
          </td>
          {LEDGER_VIEW.map(([c]) => {
            const adj = r.adjusted[c];
            return (
              <td
                key={c}
                title={adj?.memo}
                className={`num text-xs ${adj ? (adj.kind === "rounding" ? "bg-amber-100" : "bg-emerald-100") : ""} ${
                  (c === "AA" && r.v[c] !== 0) || r.v[c] < 0 ? "text-red-600" : ""
                }`}
              >
                {fmtAmount(r.v[c])}
              </td>
            );
          })}
          <td>
            <button className="btn-secondary btn-sm" onClick={() => onAdjust(r.wp, r.cust)}>
              조정
            </button>
          </td>
        </tr>
      ))}
      <tr className="bg-slate-50 font-semibold">
        <td colSpan={3}>합계</td>
        {LEDGER_VIEW.map(([c]) => (
          <td key={c} className="num text-xs">
            {fmtAmount(total[c])}
          </td>
        ))}
        <td />
      </tr>
    </>
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input className="input max-w-xs" placeholder="대표WP·사업명·고객명 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
          확인 필요한 행만 (차이·집행초과·조정·신규)
        </label>
      </div>
      <div className="max-h-[70vh] overflow-auto">
        <table className="table">
          <thead className="sticky top-0 z-10">
            <tr>
              <th>비고</th>
              <th>대표WP</th>
              <th>사업명 / 고객</th>
              {LEDGER_VIEW.map(([c, l]) => (
                <th key={c} className="text-right">
                  <span className="text-slate-400">{c}</span> {l}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {section("미정산 사업", filter(result.unsettled), result.totals.unsettled)}
            {result.settledNow.length > 0 && section(`${result.options.label} 정산`, filter(result.settledNow), result.totals.settledNow)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Distribution({ result }: { result: Result }) {
  const groups = useMemo(() => {
    const m = new Map<string, LedgerRow[]>();
    for (const r of result.unsettled) m.set(r.wp, [...(m.get(r.wp) ?? []), r]);
    return [...m];
  }, [result.unsettled]);
  return (
    <div className="max-h-[70vh] overflow-auto">
      <p className="mb-2 text-sm text-slate-600">
        사업부서 배포용입니다. 엑셀에는 담당본부와 준공여부·준공시기·미정산사유·정산예정시기 열이 함께 들어갑니다. 빨간 금액은 집행실적이 선수수탁사업비보다 많은 사업이며, 사유를 요청해야 합니다.
      </p>
      <table className="table">
        <thead className="sticky top-0">
          <tr>
            <th>대표WP</th>
            <th>사업명</th>
            <th>고객명</th>
            <th>과세</th>
            <th className="text-right">선수수탁사업비(A)</th>
            <th className="text-right">집행실적공급가액(C)</th>
            <th className="text-right">잔여사업비(A-C)</th>
            <th className="text-right">사업별 합계</th>
            <th>담당본부</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(([wp, rows]) =>
            rows.map((r, i) => (
              <tr key={r.key} className={i === rows.length - 1 ? "border-b border-slate-300" : ""}>
                {i === 0 && (
                  <td rowSpan={rows.length} className="align-top font-mono text-xs">
                    {wp}
                  </td>
                )}
                <td className="max-w-80 truncate" title={r.name}>
                  {r.name}
                </td>
                <td className="text-xs">{r.custName}</td>
                <td className="text-xs">{r.taxType}</td>
                <Amt v={r.v.L} />
                <Amt v={r.v.Q} />
                <Amt v={r.v.AC} />
                {i === 0 && (
                  <td rowSpan={rows.length} className={`num align-top font-semibold ${rows.reduce((s, x) => s + x.v.AC, 0) < 0 ? "text-red-600" : ""}`}>
                    {fmtAmount(rows.reduce((s, x) => s + x.v.AC, 0))}
                  </td>
                )}
                {i === 0 && (
                  <td rowSpan={rows.length} className="align-top text-xs">
                    {result.dept.get(wp) ?? ""}
                  </td>
                )}
              </tr>
            )),
          )}
          <tr className="bg-slate-50 font-semibold">
            <td colSpan={4}>합계</td>
            <Amt v={result.totals.unsettled.L} />
            <Amt v={result.totals.unsettled.Q} />
            <Amt v={result.totals.unsettled.AC} />
            <Amt v={result.totals.unsettled.AC} />
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Diffs({ result }: { result: Result }) {
  const main = result.diffs.filter((d) => !d.research && !d.outside);
  return (
    <div className="max-h-[70vh] overflow-auto">
      <p className="mb-2 text-sm text-slate-600">
        차이가 있으면 수탁사업시스템에 등록되지 않은 예산관리센터가 있다는 뜻입니다. 공통 PIN(154·155·179)은 KJH3로 WBS를 받아 예산관리센터별로 대조하세요.
      </p>
      <table className="table">
        <thead className="sticky top-0">
          <tr>
            <th>세세항</th>
            <th>세세항명</th>
            <th>PIN</th>
            <th className="text-right">47레포트(A)</th>
            <th className="text-right">142레포트(B)</th>
            <th className="text-right">차이(A-B)</th>
          </tr>
        </thead>
        <tbody>
          {main.map((d) => (
            <tr key={d.code} className={d.diff ? "bg-amber-50" : ""}>
              <td className="font-mono">{d.code}</td>
              <td>{d.label}</td>
              <td>{d.pin}</td>
              <Amt v={d.r47} />
              <Amt v={d.r142} />
              <Amt v={d.diff} strong />
            </tr>
          ))}
          <tr className="bg-slate-50 font-semibold">
            <td colSpan={3}>합계</td>
            <Amt v={main.reduce((s, d) => s + d.r47, 0)} />
            <Amt v={main.reduce((s, d) => s + d.r142, 0)} />
            <Amt v={main.reduce((s, d) => s + d.diff, 0)} />
          </tr>
          {result.diffs
            .filter((d) => d.research || d.outside)
            .map((d) => (
              <tr key={`x${d.code}`} className="text-slate-500">
                <td className="font-mono">{d.code}</td>
                <td>{d.research ? `${d.label} (연구원)` : d.label}</td>
                <td>{d.pin}</td>
                <Amt v={d.research ? d.r47 : null} />
                <Amt v={d.outside ? d.r142 : null} />
                <td />
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function WpChecks({ result }: { result: Result }) {
  const [all, setAll] = useState(false);
  const rows = all ? result.wpChecks : result.wpChecks.filter((w) => w.diff !== 0);
  const g = result.glTotals;
  return (
    <div className="space-y-4">
      <div className="grid gap-2 text-sm sm:grid-cols-3">
        <div className="rounded-md border border-slate-200 p-3">
          <div className="text-xs text-slate-500">원장 입금·반환 (연구원 제외)</div>
          <div className="num text-base font-semibold">{fmtAmount(-g.deposit)}</div>
        </div>
        <div className="rounded-md border border-slate-200 p-3">
          <div className="text-xs text-slate-500">원장 정산 반납</div>
          <div className="num text-base font-semibold">{fmtAmount(g.refund)}</div>
        </div>
        <div className="rounded-md border border-slate-200 p-3">
          <div className="text-xs text-slate-500">자동 제외한 역분개</div>
          <div className="num text-base font-semibold">{result.gl.filter((x) => x.group === "reversed").length}건</div>
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm text-slate-600">대표WP별: 입금현황(당기) ↔ 입금(+)반환(-) + 예수부가세 증감</p>
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> 일치하는 WP도 보기
          </label>
        </div>
        {rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-emerald-700">모든 대표WP가 일치합니다.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>대표WP</th>
                <th className="text-right">입금현황</th>
                <th className="text-right">계산</th>
                <th className="text-right">차이</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.wp} className={w.diff ? "bg-amber-50" : ""}>
                  <td className="font-mono">{w.wp}</td>
                  <Amt v={w.deposit} />
                  <Amt v={w.calc} />
                  <Amt v={w.diff} strong />
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
