"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Card, Alert } from "@/components/ui";
import { fmtAmount } from "@/lib/format";
import { KIND_LABEL, REQUIRED_KINDS, mergeInputs, parseWorkbook, type ParsedFile } from "@/lib/consign/parse";
import { compute } from "@/lib/consign/engine";
import {
  ADJUSTABLE_LABEL,
  DEFAULT_SETTINGS,
  type AdjustableCol,
  type Adjustment,
  type ErrorFix,
  type FileKind,
  type Result,
  type Settings,
} from "@/lib/consign/types";
import { num, uid } from "@/lib/consign/util";
import { formatSubItems, parseList, parseSubItems } from "@/lib/consign/settings";
import { CONSIGN_RELEASED, CONSIGN_VERSION, compareVersion } from "@/lib/consign/version";
import { ResultTabs } from "./result-tabs";

const SETTINGS_KEY = "consign-settings-v1";

function lastMonthEnd(): string {
  const d = new Date();
  const end = new Date(d.getFullYear(), d.getMonth(), 0);
  return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
}

/** "2026-06-30" → "2026년 6월말", 12월은 "2026년말" */
export function periodLabelOf(end: string): string {
  const m = end.match(/^(\d{4})-(\d{2})/);
  if (!m) return "";
  const month = Number(m[2]);
  return month === 12 ? `${m[1]}년말` : `${m[1]}년 ${month}월말`;
}

/*
 * 기준 설정: 메모리에 두고 가능하면 브라우저(localStorage)에도 저장한다.
 * PC에 저장한 HTML 파일을 열면 저장소가 막힌 브라우저도 있어 메모리 값이 기준이다.
 * 결과 엑셀 '설정' 시트에도 기록되어 다음 결산 때 전기 결과 파일로 다시 불러온다.
 */
const settingsListeners = new Set<() => void>();
let settingsRaw: string | null = null;
let settingsLoaded = false;
function readSettingsRaw(): string | null {
  if (!settingsLoaded) {
    settingsLoaded = true;
    try {
      settingsRaw = localStorage.getItem(SETTINGS_KEY);
    } catch {
      settingsRaw = null;
    }
  }
  return settingsRaw;
}
function subscribeSettings(cb: () => void) {
  settingsListeners.add(cb);
  return () => {
    settingsListeners.delete(cb);
  };
}
function writeSettings(s: Settings) {
  settingsRaw = JSON.stringify(s);
  settingsLoaded = true;
  try {
    localStorage.setItem(SETTINGS_KEY, settingsRaw);
  } catch {
    /* 저장 불가 환경은 메모리 값만 쓴다 */
  }
  settingsListeners.forEach((cb) => cb());
}
function useSettings(): Settings {
  const raw = useSyncExternalStore(subscribeSettings, readSettingsRaw, () => null);
  return useMemo(() => {
    try {
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  }, [raw]);
}

export function ConsignClient() {
  const [files, setFiles] = useState<ParsedFile[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [fileNotes, setFileNotes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [periodEnd, setPeriodEnd] = useState(lastMonthEnd);
  const [periodStart, setPeriodStart] = useState(() => `${lastMonthEnd().slice(0, 4)}-01-01`);
  const [label, setLabel] = useState("");
  const [priorLabel, setPriorLabel] = useState("");
  const settings = useSettings();
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [errorFixes, setErrorFixes] = useState<ErrorFix[]>([]);
  const [fsBalance, setFsBalance] = useState("");
  const [downloading, setDownloading] = useState(false);

  const saveSettings = writeSettings;

  const { inputs, kinds } = useMemo(() => mergeInputs(files), [files]);
  const effLabel = label || periodLabelOf(periodEnd);
  const effPriorLabel = priorLabel || inputs.prior?.label || "";

  const result: Result | null = useMemo(() => {
    if (!inputs.raw.length) return null;
    return compute(inputs, {
      periodStart,
      periodEnd,
      label: effLabel,
      priorLabel: effPriorLabel,
      settings,
      adjustments,
      errorFixes,
      fsBalance: fsBalance.trim() ? num(fsBalance) : null,
    });
  }, [inputs, periodStart, periodEnd, effLabel, effPriorLabel, settings, adjustments, errorFixes, fsBalance]);

  async function addFiles(list: FileList | File[]) {
    // FileList는 input 값을 비우면 함께 비워지므로 먼저 복사
    const picked = Array.from(list);
    setLoading(true);
    const errs: string[] = [];
    const parsed: ParsedFile[] = [];
    const { readSheets } = await import("@/lib/consign/read");
    for (const f of picked) {
      try {
        const p = parseWorkbook(f.name, readSheets(await f.arrayBuffer()));
        if (!p.sheets.length) errs.push(`${f.name}: 알아볼 수 있는 표가 없습니다. SAP에서 내려받은 원본인지 확인하세요.`);
        else parsed.push(p);
      } catch (e) {
        errs.push(`${f.name}: 파일을 읽지 못했습니다 (${e instanceof Error ? e.message : String(e)})`);
      }
    }
    const notes: string[] = [];
    const prior = parsed.find((p) => p.data.prior)?.data.prior;
    if (prior?.version && compareVersion(prior.version, CONSIGN_VERSION) > 0) {
      notes.push(
        `전기 결과 파일이 이 프로그램(v${CONSIGN_VERSION})보다 새 버전(v${prior.version})으로 만들어졌습니다. 최신 HTML 파일을 받아서 쓰세요.`,
      );
    }
    if (prior?.settings && Object.keys(prior.settings).length) {
      writeSettings({ ...DEFAULT_SETTINGS, ...prior.settings });
      notes.push("전기 결과 파일에 저장된 기준 설정(연구원 PIN, 정산 완료 예외 등)을 불러왔습니다.");
    }
    setFiles((prev) => [...prev.filter((p) => !parsed.some((n) => n.name === p.name)), ...parsed]);
    setFileErrors(errs);
    setFileNotes(notes);
    setLoading(false);
  }

  async function download() {
    if (!result) return;
    setDownloading(true);
    try {
      const { buildWorkbook } = await import("@/lib/consign/export");
      const buf = await buildWorkbook(result, inputs);
      const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `수탁사업비_${effLabel.replace(/\s/g, "")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloading(false);
    }
  }

  const applySuggestion = (adj: Adjustment[]) => setAdjustments((prev) => [...prev, ...adj.map((a) => ({ ...a, id: uid() }))]);
  const addAdjustmentFor = (wp: string, cust: string) =>
    setAdjustments((prev) => [...prev, { id: uid(), wp, cust, col: "L", amount: 0, kind: "manual", memo: "" }]);

  const missing = REQUIRED_KINDS.filter((k) => !kinds.has(k));
  const failed = result?.checks.filter((c) => !c.ok).length ?? 0;

  return (
    <div className="space-y-5">
      <Guide />

      {/* 1. 기간 */}
      <Card title="① 결산 기간">
        <div className="grid gap-3 p-4 sm:grid-cols-4">
          <div>
            <label className="label">시작일</label>
            <input type="date" className="input" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
          </div>
          <div>
            <label className="label">종료일</label>
            <input type="date" className="input" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
          </div>
          <div>
            <label className="label">당기 표시</label>
            <input className="input" placeholder={periodLabelOf(periodEnd)} value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div>
            <label className="label">전기 표시</label>
            <input className="input" placeholder={inputs.prior?.label || "예: 2025년말"} value={priorLabel} onChange={(e) => setPriorLabel(e.target.value)} />
          </div>
        </div>
        <p className="px-4 pb-4 text-xs text-slate-500">
          입금현황은 이 기간에 전기된 건만 대표WP별 검증에 씁니다. SAP 조회 기간(ZRCOCC0142 기간(월), ZRFIGL0058 조회년월)도 같은 기간으로 맞춰 주세요.
        </p>
      </Card>

      {/* 2. 파일 */}
      <Card
        title="② SAP 자료 올리기"
        actions={
          files.length > 0 && (
            <button
              className="btn-secondary btn-sm"
              onClick={() => {
                setFiles([]);
                setFileErrors([]);
                setFileNotes([]);
              }}
            >
              모두 지우기
            </button>
          )
        }
      >
        <div className="p-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
              dragging ? "border-slate-500 bg-slate-50" : "border-slate-300 hover:bg-slate-50"
            }`}
          >
            <p className="text-sm font-medium text-slate-700">{loading ? "읽는 중…" : "엑셀 파일을 끌어다 놓거나 클릭해서 선택하세요"}</p>
            <p className="mt-1 text-xs text-slate-500">여러 파일을 한 번에 올려도 됩니다. 헤더를 보고 자료 종류를 자동으로 구분합니다.</p>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          {fileErrors.map((e) => (
            <p key={e} className="mt-2 text-sm text-red-700">
              {e}
            </p>
          ))}
          {fileNotes.map((n) => (
            <p key={n} className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {n}
            </p>
          ))}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-500">필요한 자료</h3>
              <ul className="space-y-1 text-sm">
                {(Object.keys(KIND_LABEL) as FileKind[]).map((k) => {
                  const ok = kinds.has(k);
                  const required = REQUIRED_KINDS.includes(k);
                  return (
                    <li key={k} className="flex items-center gap-2">
                      <span className={ok ? "text-emerald-600" : required ? "text-slate-400" : "text-slate-300"}>{ok ? "✔" : "○"}</span>
                      <span className={ok ? "text-slate-800" : "text-slate-500"}>{KIND_LABEL[k]}</span>
                      {!required && <span className="badge bg-slate-100 text-slate-500">선택</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-500">올린 파일</h3>
              {files.length === 0 ? (
                <p className="text-sm text-slate-400">아직 없습니다.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {files.map((f) => (
                    <li key={f.name} className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-800">{f.name}</div>
                        <div className="text-xs text-slate-500">
                          {f.sheets.map((s) => `${KIND_LABEL[s.kind]} ${s.rows.toLocaleString()}행`).join(" · ")}
                          {f.unknown.length > 0 && <span className="text-amber-600"> · 미확인 시트: {f.unknown.join(", ")}</span>}
                        </div>
                      </div>
                      <button className="btn-secondary btn-sm shrink-0" onClick={() => setFiles((p) => p.filter((x) => x.name !== f.name))}>
                        빼기
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {files.length > 0 && missing.length > 0 && (
            <div className="mt-4">
              <Alert kind="info">
                아직 없는 자료: {missing.map((k) => KIND_LABEL[k]).join(", ")}. 없는 자료와 관련된 검증은 불일치로 나올 수 있습니다.
                {!kinds.has("prior") && " 전기 결과 파일이 없으면 신규·당기 정산 구분과 전기 금액이 비어 있게 됩니다."}
              </Alert>
            </div>
          )}
        </div>
      </Card>

      {/* 3. 설정 */}
      <SettingsCard settings={settings} onChange={saveSettings} />

      {/* 4. 조정 */}
      <Card title="③ 수기 조정">
        <div className="space-y-5 p-4">
          {result && result.suggestions.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-500">자동 제안</h3>
              <ul className="space-y-1.5">
                {result.suggestions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                    <span className="text-amber-900">{s.reason}</span>
                    <button className="btn-secondary btn-sm shrink-0" onClick={() => applySuggestion(s.adjustments)}>
                      적용 ({s.adjustments.length}건)
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <AdjustmentEditor result={result} adjustments={adjustments} onChange={setAdjustments} />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500">전기 기준 오류 수정 (총괄표)</h3>
              <button
                className="btn-secondary btn-sm"
                onClick={() => setErrorFixes((p) => [...p, { id: uid(), side: "C", amount: 0, memo: "" }])}
              >
                + 추가
              </button>
            </div>
            {errorFixes.length === 0 ? (
              <p className="text-sm text-slate-400">없음</p>
            ) : (
              <div className="space-y-2">
                {errorFixes.map((f) => (
                  <div key={f.id} className="grid grid-cols-[10rem_12rem_1fr_auto] gap-2">
                    <select
                      className="input"
                      value={f.side}
                      onChange={(e) => setErrorFixes((p) => p.map((x) => (x.id === f.id ? { ...x, side: e.target.value as "C" | "D" } : x)))}
                    >
                      <option value="C">선수수탁사업비</option>
                      <option value="D">집행실적</option>
                    </select>
                    <AmountInput value={f.amount} onChange={(v) => setErrorFixes((p) => p.map((x) => (x.id === f.id ? { ...x, amount: v } : x)))} />
                    <input
                      className="input"
                      placeholder="내용 (예: 황간지하차도 24년 집행실적 증가)"
                      value={f.memo}
                      onChange={(e) => setErrorFixes((p) => p.map((x) => (x.id === f.id ? { ...x, memo: e.target.value } : x)))}
                    />
                    <button className="btn-danger btn-sm" onClick={() => setErrorFixes((p) => p.filter((x) => x.id !== f.id))}>
                      삭제
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="max-w-sm">
            <label className="label">재무제표상 수탁사업자금 (선택, 차액 산출용)</label>
            <input className="input text-right font-mono" inputMode="numeric" value={fsBalance} onChange={(e) => setFsBalance(e.target.value)} placeholder="예: 1,308,766,749,695" />
          </div>
        </div>
      </Card>

      {/* 5. 결과 */}
      {result ? (
        <Card
          title="④ 결과"
          actions={
            <>
              <span className={`badge ${failed ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                검증 {result.checks.length - failed}/{result.checks.length} 일치
              </span>
              <span className="badge bg-slate-100 text-slate-700">조치 {result.actions.length}건</span>
              <button className="btn-primary btn-sm" onClick={download} disabled={downloading}>
                {downloading ? "만드는 중…" : "엑셀 내려받기"}
              </button>
            </>
          }
        >
          <ResultTabs result={result} onAdjust={addAdjustmentFor} />
        </Card>
      ) : (
        <Card title="④ 결과">
          <p className="px-4 py-10 text-center text-sm text-slate-400">수탁사업 현황(ZRFIGL0058 전체) 파일을 올리면 결과가 나타납니다.</p>
        </Card>
      )}
    </div>
  );
}

export function AmountInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(value ? value.toLocaleString("ko-KR") : "");
  // 바깥에서 값이 바뀌면(제안 적용 등) 입력란도 맞춘다
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (num(text) !== value) setText(value ? value.toLocaleString("ko-KR") : "");
  }
  return (
    <input
      className="input text-right font-mono"
      inputMode="numeric"
      value={text}
      placeholder="0"
      onChange={(e) => {
        setText(e.target.value);
        onChange(num(e.target.value));
      }}
      onBlur={() => setText(value ? value.toLocaleString("ko-KR") : "")}
    />
  );
}

function AdjustmentEditor({
  result,
  adjustments,
  onChange,
}: {
  result: Result | null;
  adjustments: Adjustment[];
  onChange: (a: Adjustment[]) => void;
}) {
  const rows = useMemo(() => (result ? [...result.unsettled, ...result.settledNow] : []), [result]);
  const wps = useMemo(() => [...new Set(rows.map((r) => r.wp))], [rows]);
  const update = (id: string, patch: Partial<Adjustment>) => onChange(adjustments.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-500">
          사업별 금액 조정 <span className="font-normal">— 초록: 수기수정(토지보상비 비과세 등), 노랑: 단수조정</span>
        </h3>
        <button
          className="btn-secondary btn-sm"
          onClick={() => onChange([...adjustments, { id: uid(), wp: "", cust: "", col: "L", amount: 0, kind: "manual", memo: "" }])}
        >
          + 추가
        </button>
      </div>
      <datalist id="consign-wps">
        {wps.map((w) => (
          <option key={w} value={w} />
        ))}
      </datalist>
      {adjustments.length === 0 ? (
        <p className="text-sm text-slate-400">없음 — 결과의 정리용 표에서 행마다 &lsquo;조정&rsquo; 버튼으로도 추가할 수 있습니다.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>대표WP</th>
                <th>고객</th>
                <th>열</th>
                <th className="text-right">금액(±)</th>
                <th>구분</th>
                <th>메모</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {adjustments.map((a) => {
                const custs = rows.filter((r) => r.wp === a.wp);
                return (
                  <tr key={a.id} className={a.kind === "rounding" ? "bg-amber-50" : "bg-emerald-50/50"}>
                    <td className="w-36">
                      <input className="input" list="consign-wps" value={a.wp} onChange={(e) => update(a.id, { wp: e.target.value.trim(), cust: rows.find((r) => r.wp === e.target.value.trim())?.cust ?? a.cust })} />
                    </td>
                    <td className="w-56">
                      {custs.length > 0 ? (
                        <select className="input" value={a.cust} onChange={(e) => update(a.id, { cust: e.target.value })}>
                          {custs.map((r) => (
                            <option key={r.cust} value={r.cust}>
                              {r.cust} {r.custName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input className="input" placeholder="고객코드" value={a.cust} onChange={(e) => update(a.id, { cust: e.target.value.trim() })} />
                      )}
                    </td>
                    <td className="w-52">
                      <select className="input" value={a.col} onChange={(e) => update(a.id, { col: e.target.value as AdjustableCol })}>
                        {(Object.keys(ADJUSTABLE_LABEL) as AdjustableCol[]).map((c) => (
                          <option key={c} value={c}>
                            {c} {ADJUSTABLE_LABEL[c]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-44">
                      <AmountInput value={a.amount} onChange={(v) => update(a.id, { amount: v })} />
                    </td>
                    <td className="w-28">
                      <select className="input" value={a.kind} onChange={(e) => update(a.id, { kind: e.target.value as Adjustment["kind"] })}>
                        <option value="manual">수기수정</option>
                        <option value="rounding">단수조정</option>
                      </select>
                    </td>
                    <td>
                      <input className="input" value={a.memo} onChange={(e) => update(a.id, { memo: e.target.value })} />
                    </td>
                    <td>
                      <button className="btn-danger btn-sm" onClick={() => onChange(adjustments.filter((x) => x.id !== a.id))}>
                        삭제
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {result && adjustments.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          조정 합계: 선수수탁사업비 {fmtAmount(adjustments.filter((a) => a.col === "L").reduce((s, a) => s + a.amount, 0))} · 예수부가세{" "}
          {fmtAmount(adjustments.filter((a) => a.col === "M").reduce((s, a) => s + a.amount, 0))}
        </p>
      )}
    </div>
  );
}

function SettingsCard({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [open, setOpen] = useState(false);
  const subText = formatSubItems(settings.researchSubItems);
  return (
    <Card
      title="기준 설정"
      actions={
        <button className="btn-secondary btn-sm" onClick={() => setOpen((o) => !o)}>
          {open ? "접기" : "펼치기"}
        </button>
      }
    >
      {open ? (
        <div key={JSON.stringify(settings)} className="grid gap-4 p-4 sm:grid-cols-2">
          <div>
            <label className="label">연구원 PIN (쉼표로 구분)</label>
            <input
              className="input"
              defaultValue={settings.researchPins.join(", ")}
              onBlur={(e) => onChange({ ...settings, researchPins: parseList(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">연구원 세세항:PIN (예: 578:184, 639:294)</label>
            <input
              className="input"
              defaultValue={subText}
              onBlur={(e) => onChange({ ...settings, researchSubItems: parseSubItems(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">정산 완료 예외 대표WP (쉼표로 구분)</label>
            <input
              className="input"
              defaultValue={settings.excludedWps.join(", ")}
              onBlur={(e) => onChange({ ...settings, excludedWps: parseList(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">수탁공사예납금 약정항목</label>
              <input className="input" defaultValue={settings.depositCommitment} onBlur={(e) => onChange({ ...settings, depositCommitment: e.target.value.trim() })} />
            </div>
            <div>
              <label className="label">단수 차이 한도(원)</label>
              <input
                className="input"
                defaultValue={settings.roundingLimit}
                onBlur={(e) => onChange({ ...settings, roundingLimit: num(e.target.value) })}
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <button className="btn-secondary btn-sm" onClick={() => onChange(DEFAULT_SETTINGS)}>
              기본값으로
            </button>
          </div>
        </div>
      ) : (
        <p className="px-4 py-3 text-xs text-slate-500">
          연구원 PIN {settings.researchPins.join("·")} / 세세항 {subText} / 정산 완료 예외 {settings.excludedWps.join(", ") || "없음"}
        </p>
      )}
    </Card>
  );
}

/** 처음 쓰는 사람을 위한 순서 안내 (결산이 1년에 몇 번뿐이라 매번 펼쳐 볼 수 있게) */
function Guide() {
  return (
    <details className="card group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm font-semibold text-slate-800">
          사용 방법 <span className="font-normal text-slate-400 group-open:hidden">— 펼쳐 보기</span>
        </span>
        <span className="text-xs text-slate-400">
          프로그램 v{CONSIGN_VERSION} · {CONSIGN_RELEASED}
        </span>
      </summary>
      <ol className="list-decimal space-y-1.5 border-t border-slate-200 py-3 pr-4 pl-9 text-sm text-slate-700">
        <li>결산 기간을 넣습니다. SAP 조회 기간(ZRCOCC0142 기간, ZRFIGL0058 조회년월)도 같은 기간으로 맞춥니다.</li>
        <li>
          SAP에서 아래 ②의 &lsquo;필요한 자료&rsquo;를 받아 <b>가공하지 않고 그대로</b> 올립니다. 지난 결산 때 이 화면에서 내려받은 결과 엑셀(또는 기존
          정리 엑셀)을 &lsquo;전기 결과 파일&rsquo;로 함께 올립니다.
        </li>
        <li>④ 결과의 검증과 조치 목록을 확인합니다. SAP에서 조치(실적 배치, 예산관리센터 등록 등)를 했다면 해당 자료를 다시 받아 올립니다.</li>
        <li>토지보상비 비과세처럼 판단이 필요한 금액은 ③ 수기 조정에 사유와 함께 입력합니다.</li>
        <li>
          엑셀을 내려받아 보관합니다. <b>이 파일이 다음 결산의 전기 결과 파일</b>이 되고, 수기 조정과 기준 설정도 함께 이어집니다.
        </li>
      </ol>
    </details>
  );
}
