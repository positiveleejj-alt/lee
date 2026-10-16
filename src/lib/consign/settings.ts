import type { Cell, Settings } from "./types";
import { code, norm, num } from "./util";

/** "184, 294 320" → ["184","294","320"] */
export const parseList = (text: string) => text.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);

/** "578:184, 639:294" → { "578": "184", "639": "294" } */
export function parseSubItems(text: string): Record<string, string> {
  return Object.fromEntries(
    text
      .split(",")
      .map((x) => x.split(":").map((y) => y.trim()))
      .filter((x) => x[0] && x[1]),
  );
}

export const formatSubItems = (m: Record<string, string>) =>
  Object.entries(m)
    .map(([s, p]) => `${s}:${p}`)
    .join(", ");

/* 결과 엑셀 '설정' 시트의 행 이름 — 다음 결산 때 이 이름으로 다시 읽는다 */
const LABEL = {
  version: "프로그램 버전",
  researchPins: "연구원 PIN",
  researchSubItems: "연구원 세세항(세세항:PIN)",
  excludedWps: "정산 완료 예외 대표WP",
  depositCommitment: "수탁공사예납금 약정항목",
  roundingLimit: "단수 차이 한도(원)",
} as const;

export function settingsToRows(s: Settings, version: string): [string, string | number][] {
  return [
    [LABEL.version, version],
    [LABEL.researchPins, s.researchPins.join(", ")],
    [LABEL.researchSubItems, formatSubItems(s.researchSubItems)],
    [LABEL.excludedWps, s.excludedWps.join(", ")],
    [LABEL.depositCommitment, s.depositCommitment],
    [LABEL.roundingLimit, s.roundingLimit],
  ];
}

/** '설정' 시트 → 기준 설정·프로그램 버전 */
export function settingsFromGrid(grid: Cell[][]): { settings: Partial<Settings>; version?: string } {
  // 행의 첫 값 = 항목, 바로 오른쪽 = 값 (예외 WP를 모두 지운 경우처럼 값이 비어 있을 수 있음)
  const values = new Map<string, Cell>();
  for (const r of grid) {
    const row = r ?? [];
    const i = row.findIndex((c) => c != null && c !== "");
    if (i >= 0) values.set(norm(row[i]), row[i + 1] ?? "");
  }
  const get = (label: string) => values.get(norm(label));
  const settings: Partial<Settings> = {};
  if (get(LABEL.researchPins) != null) settings.researchPins = parseList(code(get(LABEL.researchPins)));
  if (get(LABEL.researchSubItems) != null) settings.researchSubItems = parseSubItems(code(get(LABEL.researchSubItems)));
  if (get(LABEL.excludedWps) != null) settings.excludedWps = parseList(code(get(LABEL.excludedWps)));
  if (get(LABEL.depositCommitment) != null) settings.depositCommitment = code(get(LABEL.depositCommitment));
  if (get(LABEL.roundingLimit) != null) settings.roundingLimit = num(get(LABEL.roundingLimit));
  const version = get(LABEL.version) != null ? code(get(LABEL.version)) : undefined;
  return { settings, version };
}
