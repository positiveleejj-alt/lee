"use client";

import { useMemo, useState } from "react";
import type { ParsedFile } from "@/lib/consign/parse";
import type { FileKind } from "@/lib/consign/types";
import { useStored, writeStored } from "./stored";

/**
 * 준비 체크리스트 — 받는 방법은 「수탁사업 현황 관리」 매뉴얼(v1_261016) 내용 그대로.
 * 매뉴얼의 실행 아이콘은 ‘실행(F8)’으로 적었다.
 */
interface Item {
  id: string;
  /** 올리면 자동 체크되는 자료 (없으면 SAP에서 하는 할 일) */
  kind?: FileKind;
  title: string;
  where: string;
  /** 매뉴얼 항목 번호 */
  manual?: string;
  steps: string[];
  /** 매뉴얼에서 엑셀로 손으로 하던 일 중 이 화면이 대신하는 것 */
  automated?: string[];
  /** 매뉴얼 TIP */
  tips?: string[];
  note?: string;
  optional?: boolean;
}

const SPREADSHEET = "‘스프레드시트’ 선택 > ‘모든 사용 가능 포맷에서 선택’ 클릭 > ‘Excel – 기존 XXL 형식’ 선택 > ‘테이블’ 선택";
const SAVE = "열린 엑셀을 파일(.xlsx)로 저장해서 이 화면에 올리기";
const Q58 = "‘본부’ 선택(전체 사업(ALL)) > ‘(실적)조회년월’ 입력(자료를 추출하고자 하는 기간의 마지막 달) > 실행(F8)";

/** 매뉴얼 순서대로: 예산관리센터 → (신규 센터 실적 배치) → 142 → 47 → 시스템로우데이터 → 입금·정산 → 원장 */
export const CHECKLIST: Item[] = [
  {
    id: "reg",
    kind: "reg",
    title: "등록된 예산관리센터",
    where: "ZRFIGL0057 수탁공사 기본정보 관리",
    manual: "1.가",
    steps: [
      "[SAP]-[수탁공사 기본정보 관리(ZRFIGL0057)]",
      "‘본부’ 선택(전체 사업(ALL)) > 실행(F8)",
      "‘모든 예산코드 보기’ 클릭",
      `필드 우클릭 > ${SPREADSHEET}`,
      SAVE,
    ],
    automated: [
      "복사하여 “등록된 예산관리센터” 시트에 붙여넣기",
      "정산이 완료된 사업(179121S54C, 179311C92C2)과 연구원 관련 PIN(184, 294, 320)을 별도의 필드로 분리 — ‘기준 설정’ 값으로 자동 구분",
      "1.나 전기 자료와 비교하여 신규 예산관리센터 식별(COUNTIFS) — 전기 결과 파일을 올리면 바로 아래 2번에 표시",
    ],
  },
  {
    id: "batch",
    title: "신규 예산관리센터 실적 배치",
    where: "ZRFIGL0058B 수탁사업 실적 배치",
    manual: "1.다",
    steps: [
      "[SAP]-[수탁사업 실적 배치(ZRFIGL0058B)]",
      "‘개별실행’ 체크 > ‘전기월’ 입력(월 결산이 완료된 기간) > ‘예산관리센터’ 입력(신규 예산관리센터 전체 — ‘신규 복사’ 버튼으로 복사해 붙여넣기) > 실행(F8)",
      "‘개별실행’ 체크 해제 > ‘실행년월’ 입력(월 결산이 완료된 기간) > 실행(F8)",
    ],
    tips: ["PIN과 대표 WP가 같으면 실적 배치 불가", "월별로 신경 써서 개별실행한 뒤 전체 실행 (매뉴얼 4.사)"],
    note: "142레포트를 받기 전에 합니다. 1번 파일과 전기 결과 파일을 올리면 신규 예산관리센터를 찾아 드립니다.",
  },
  {
    id: "r142",
    kind: "r142",
    title: "사업비 예산실적 (142레포트)",
    where: "ZRCOCC0142 사업비 예산실적 조회",
    manual: "2.가",
    steps: [
      "[SAP]-[사업비 예산실적 조회(ZRCOCC0142)]",
      "‘예산센터’ 입력(“등록된 예산관리센터”의 ‘예산관리센터’ 열 전체 — 1번 줄 ‘예산관리센터 복사’ 버튼으로 복사해 붙여넣기)",
      "‘기간(월)’ 입력(수탁사업비 현황을 정리하고자 하는 기간) > 실행(F8)",
      `필드 우클릭 > ${SPREADSHEET}`,
      SAVE,
    ],
    automated: [
      "배정예산이 0인 행 삭제",
      "복사하여 “142레포트” 시트에 붙여넣기 > 세세항 표시(MID)",
      "2.다 수탁사업비시스템과 예산집행실적 비교 — 결과의 ‘47↔142 차이’ 탭",
    ],
  },
  {
    id: "r47",
    kind: "r47",
    title: "세세항별 실적 (47레포트)",
    where: "ZRCOCC0047 사업별 부문예산관리자 실적조회",
    manual: "2.나",
    steps: ["[SAP]-[사업별 부문예산관리자 실적조회(ZRCOCC0047)]", "‘세세항 기준 Excel Download’ 클릭 > 저장"],
    automated: ["복사하여 “47레포트” 시트에 붙여넣기", "연구원 관련 세세항(578, 639, 651)을 별도의 필드로 분리"],
    tips: ["예산집행실적(aka 47레포트)은 부가세가 포함된 금액으로 추출됨"],
  },
  {
    id: "raw",
    kind: "raw",
    title: "수탁사업 현황 (시스템로우데이터)",
    where: "ZRFIGL0058 수탁공사 입금/정산 처리",
    manual: "3.가.1)",
    steps: ["[SAP]-[수탁공사 입금/정산 처리(ZRFIGL0058)]", Q58, `‘엑스포트’ 클릭 > ${SPREADSHEET}`, SAVE],
    automated: [
      "복사하여 “시스템로우데이터” 시트에 붙여넣기 > 연구원 관련 PIN(184, 294, 320) 삭제 — 지우지 말고 그대로 올리면 자동으로 나눔",
      "3.가.2)~6) 정리용 시트에 붙여넣기, 신규·정산 사업 표시(COUNTIFS), 중복 값 제거, SUMIFS",
      "3.나 당기에 정산이 완료된 사업 구분",
    ],
    tips: ["전기 자료에 없어서 신규 사업으로 분류하였으나 정산이 완료된 경우, 실제 신규 사업이 아니라서 오류의 원인이 될 수 있음 — 이런 사업은 조치 목록 ‘자료 확인’에 표시"],
  },
  {
    id: "deposit",
    kind: "deposit",
    title: "입금현황",
    where: "ZRFIGL0058 (같은 조회 화면)",
    manual: "4.다.1)",
    steps: ["[SAP]-[수탁공사 입금/정산 처리(ZRFIGL0058)]", Q58, `입금현황 필드에서 ‘엑스포트’ 클릭 > ${SPREADSHEET} > 저장`],
    automated: [
      "수탁사업비 현황을 정리하고자 하는 기간 외의 행 삭제 — ① 결산 기간으로 자동 제외",
      "선수수탁사업비가 0인 행 삭제",
      "4.다.2)~4) 대표 WP별 입금액 합계와 차이 확인 — 결과의 ‘입금 검증’ 탭",
    ],
    tips: ["실제로 입금되지 않았으나 선금 오류 등으로 인해 결산 시 선수수탁사업비를 증액시킨 경우 입금으로 인식 (예: 336620A01C)"],
  },
  {
    id: "settle",
    kind: "settle",
    title: "정산현황",
    where: "ZRFIGL0058 (같은 조회 화면)",
    steps: ["[SAP]-[수탁공사 입금/정산 처리(ZRFIGL0058)]", Q58, `정산현황 필드에서 ‘엑스포트’ 클릭 > ${SPREADSHEET} > 저장`],
    note: "매뉴얼에는 따로 없는 자료입니다(기존 엑셀의 ‘정산현황’ 시트). 당기 정산 사업의 확정 집행실적과 원장 반납 전표를 맞추는 데 씁니다. 이번 기간에 정산한 사업이 없으면 건너뛰어도 됩니다.",
  },
  {
    id: "gl",
    kind: "gl",
    title: "선수수탁사업비 원장",
    where: "G/L 계정 21119002 (회사 코드 KR10, 원장 0L)",
    manual: "4.가",
    steps: ["선수수탁사업비(21119002) 총잔액 내역 추출 (결산 기간)", "스프레드시트로 저장해서 이 화면에 올리기"],
    automated: [
      "반제전표가 존재하는 행만 필터링한 후, 반제전표를 모두 조회하여 추출기간 내에 역분개된 경우 해당 행 삭제 — 같은 반제전표로 상계되어 합계가 0인 행을 자동 제외(결과 엑셀 ‘입금 및 반환 확인’ 시트에서 확인)",
      "복사하여 “입금 및 반환 확인” 시트에 붙여넣기",
      "정산이 완료된 사업과 연구원 관련 PIN을 별도의 필드로 분리",
      "4.나.2) 입금(+)·반환(-) 열 합계와 원장 금액 합계 일치 확인 — 검증 항목",
    ],
    tips: ["수탁사업비 정산 시, 반납금액의 약정항목은 입금전표와 동일하게 116000000003(수탁공사예납금)으로 하여 수탁공사예납금이 차감 처리됨 — 이 약정항목으로 입금·반납을 구분"],
  },
  {
    id: "prior",
    kind: "prior",
    title: "전기 결과 파일",
    where: "지난 결산 때 이 화면에서 내려받은 엑셀",
    steps: ["‘수탁사업비_OOOO년O월말.xlsx’ 파일을 그대로 올리기", "처음 쓸 때는 기존에 쓰던 정리 엑셀도 됩니다"],
    automated: [
      "전기 자료와 비교(COUNTIFS, WP & 고객코드 조건)와 전기 데이터 불러오기 — 매뉴얼 1.나, 3.가.3)~6)",
      "4.나.1) 전기에 수기로 수정한 사업(초록색 음영) 확인 — 조정내역 이월 제안으로 표시",
    ],
  },
  {
    id: "master",
    kind: "master",
    title: "수탁공사 기본정보 (담당부서)",
    where: "ZRFIGL0057 첫 화면 사업 목록",
    manual: "7.가.2)",
    steps: ["[SAP]-[수탁공사 기본정보 관리(ZRFIGL0057)]", "‘본부’ 선택(전체 사업(ALL)) > 실행(F8)", `‘엑스포트’ 클릭 > ${SPREADSHEET}`, SAVE],
    automated: ["대표 WP를 기준으로 담당부서 입력(VLOOKUP) — 배포용 시트에 자동으로 넣음"],
    optional: true,
  },
];

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* 클립보드 API가 막힌 환경은 아래 방식으로 */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function CopyButton({ label, values, title }: { label: string; values: string[]; title: string }) {
  const [state, setState] = useState<"" | "ok" | "fail">("");
  return (
    <button
      className="btn-secondary btn-sm"
      title={title}
      onClick={async () => {
        setState((await copyText(values.join("\r\n"))) ? "ok" : "fail");
        setTimeout(() => setState(""), 3000);
      }}
    >
      {state === "ok" ? "복사됨 ✔" : state === "fail" ? "복사 실패" : label}
    </button>
  );
}

export function Checklist({
  files,
  periodEnd,
  centers,
  newCenters,
}: {
  files: ParsedFile[];
  periodEnd: string;
  centers: string[];
  /** 전기 대비 신규 예산관리센터 (1번 파일과 전기 결과 파일이 있어야 계산, 없으면 null) */
  newCenters: string[] | null;
}) {
  // 결산 기간마다 따로 기억 (다음 결산은 빈 체크리스트로 시작)
  const key = `consign-checklist:${periodEnd}`;
  const raw = useStored(key);
  const checked = useMemo(() => {
    try {
      return new Set<string>(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set<string>();
    }
  }, [raw]);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const uploads = (k?: FileKind) =>
    k ? files.flatMap((f) => f.sheets.filter((s) => s.kind === k).map((s) => ({ file: f.name, rows: s.rows }))) : [];
  // 신규 예산관리센터가 없으면 실적 배치는 할 일이 없음
  const autoDone = (it: Item) => (it.kind ? uploads(it.kind).length > 0 : it.id === "batch" && newCenters?.length === 0);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id);
    else next.delete(id);
    writeStored(key, JSON.stringify([...next]));
  };
  const required = CHECKLIST.filter((i) => !i.optional);
  const fileItems = required.filter((i) => i.kind);
  const uploadedCount = fileItems.filter((i) => autoDone(i)).length;
  const readyCount = required.filter((i) => autoDone(i) || checked.has(i.id)).length;

  return (
    <div className="rounded-lg border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <h3 className="text-sm font-semibold text-slate-800">
          준비 체크리스트
          <span className={`ml-2 badge ${readyCount === required.length ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
            준비 {readyCount}/{required.length}
          </span>
          <span className="ml-1 badge bg-white text-slate-600">
            파일 {uploadedCount}/{fileItems.length}
          </span>
        </h3>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>매뉴얼 순서 · 끝낸 일은 체크 · 파일을 올리면 자동 체크</span>
          {checked.size > 0 && (
            <button className="btn-secondary btn-sm" onClick={() => writeStored(key, "[]")}>
              체크 지우기
            </button>
          )}
        </div>
      </div>
      <ul className="divide-y divide-slate-100">
        {CHECKLIST.map((it, idx) => {
          const up = uploads(it.kind);
          const auto = autoDone(it);
          const done = auto || checked.has(it.id);
          const isOpen = open.has(it.id);
          const inputId = `consign-check-${it.id}`;
          let status: string;
          let statusCls = "text-slate-400";
          if (it.kind) {
            if (up.length) {
              status = `✔ 올림 · ${up.map((u) => `${u.file} ${u.rows.toLocaleString()}행`).join(", ")}`;
              statusCls = "text-emerald-700";
            } else if (done) {
              status = "받음 · 아직 안 올림";
              statusCls = "text-amber-700";
            } else status = "준비 전";
          } else if (newCenters == null) {
            status = done ? "완료" : "1번 파일·전기 결과 파일을 올리면 신규 센터 표시";
            statusCls = done ? "text-emerald-700" : "text-slate-400";
          } else if (newCenters.length === 0) {
            status = "✔ 신규 예산관리센터 없음 — 할 일 없음";
            statusCls = "text-emerald-700";
          } else {
            status = `신규 예산관리센터 ${newCenters.length.toLocaleString()}개${done ? " · 완료" : ""}`;
            statusCls = done ? "text-emerald-700" : "text-amber-700";
          }
          return (
            <li key={it.id} className={done ? "bg-emerald-50/40" : ""}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <input
                  id={inputId}
                  type="checkbox"
                  className={`size-4 shrink-0 accent-emerald-600 ${auto ? "cursor-default" : "cursor-pointer"}`}
                  checked={done}
                  aria-readonly={auto}
                  title={auto ? "자동으로 체크되었습니다" : "끝냈으면 체크"}
                  // 올린 자료는 파일을 빼기 전까지 체크된 상태로 둔다
                  onChange={(e) => !auto && toggle(it.id, e.target.checked)}
                />
                <label htmlFor={inputId} className="min-w-0 flex-1 cursor-pointer">
                  <span className={`text-sm font-medium ${done ? "text-slate-600" : "text-slate-900"}`}>
                    {idx + 1}. {it.title}
                  </span>
                  {!it.kind && <span className="ml-1.5 badge bg-sky-100 text-sky-800">SAP 작업</span>}
                  {it.optional && <span className="ml-1.5 badge bg-slate-100 text-slate-500">선택</span>}
                  <span className="ml-2 text-xs text-slate-500">{it.where}</span>
                </label>
                <span className={`text-xs ${statusCls}`} title={up.map((u) => u.file).join(", ")}>
                  {status}
                </span>
                {it.id === "reg" && centers.length > 0 && (
                  <CopyButton
                    label={`예산관리센터 ${centers.length.toLocaleString()}개 복사`}
                    values={centers}
                    title="ZRCOCC0142 ‘예산센터’ 입력란에 붙여넣기"
                  />
                )}
                {it.id === "batch" && newCenters && newCenters.length > 0 && (
                  <CopyButton
                    label={`신규 ${newCenters.length.toLocaleString()}개 복사`}
                    values={newCenters}
                    title="ZRFIGL0058B ‘예산관리센터’ 입력란에 붙여넣기"
                  />
                )}
                <button
                  className="btn-secondary btn-sm"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpen((prev) => {
                      const next = new Set(prev);
                      if (next.has(it.id)) next.delete(it.id);
                      else next.add(it.id);
                      return next;
                    })
                  }
                >
                  {it.kind ? "받는 방법" : "하는 방법"} {isOpen ? "▴" : "▾"}
                </button>
              </div>
              {isOpen && (
                <div className="space-y-2 px-10 pb-3 text-sm text-slate-700">
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-500">
                      SAP에서 {it.kind ? "받는" : "하는"} 순서{it.manual && <span className="ml-1.5 badge bg-slate-100 text-slate-600">매뉴얼 {it.manual}</span>}
                    </div>
                    <ol className="list-decimal space-y-0.5 pl-5">
                      {it.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </div>
                  {it.note && <p className="text-xs text-slate-600">{it.note}</p>}
                  {it.automated && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-emerald-800">이제 안 해도 되는 작업 (이 화면이 대신함)</div>
                      <ul className="space-y-0.5 text-xs text-emerald-900">
                        {it.automated.map((a) => (
                          <li key={a}>✓ {a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {it.tips && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-amber-800">TIP (매뉴얼)</div>
                      <ul className="space-y-0.5 text-xs text-amber-900">
                        {it.tips.map((t) => (
                          <li key={t}>• {t}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
