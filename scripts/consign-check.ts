/**
 * 수탁사업비 정리 엔진 점검 스크립트
 *   npx tsx scripts/consign-check.ts <자료폴더> [expected.json]
 * 자료폴더의 모든 엑셀 파일을 읽어 계산하고 검증 결과를 출력한다.
 * expected.json(행별 기대값)이 있으면 정리용 시트를 행 단위로 대조한다.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readSheets } from "../src/lib/consign/read";
import { mergeInputs, parseWorkbook } from "../src/lib/consign/parse";
import { compute } from "../src/lib/consign/engine";
import { buildWorkbook } from "../src/lib/consign/export";
import { DEFAULT_SETTINGS, type Adjustment, type AmountCol } from "../src/lib/consign/types";

const dir = process.argv[2];
const expectedPath = process.argv[3];
const adjPath = process.argv[4];
if (!dir) {
  console.error("usage: tsx scripts/consign-check.ts <dir> [expected.json] [options.json]");
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((f) => /\.(xlsx|xls|csv)$/i.test(f))
  .map((f) => parseWorkbook(f, readSheets(readFileSync(join(dir, f)))));
for (const f of files) console.log(`${f.name}: ${f.sheets.map((s) => `${s.kind}(${s.rows})`).join(", ")}${f.unknown.length ? ` 미확인: ${f.unknown}` : ""}`);

const { inputs } = mergeInputs(files);
const extra = adjPath ? JSON.parse(readFileSync(adjPath, "utf8")) : {};
const result = compute(inputs, {
  periodStart: extra.periodStart ?? "2026-01-01",
  periodEnd: extra.periodEnd ?? "2026-06-30",
  label: extra.label ?? "2026년 6월말",
  priorLabel: inputs.prior?.label ?? "2025년말",
  settings: DEFAULT_SETTINGS,
  adjustments: (extra.adjustments ?? []) as Adjustment[],
  errorFixes: extra.errorFixes ?? [],
  fsBalance: null,
});

const f = (n: number | null) => (n == null ? "" : n.toLocaleString("ko-KR"));
console.log("\n[총괄표]");
for (const s of result.summary) console.log(`  ${s.label.padEnd(36)} ${f(s.C).padStart(20)} ${f(s.D).padStart(20)} ${f(s.E).padStart(20)}`);
console.log("\n[검증]");
for (const c of result.checks) console.log(`  ${c.ok ? "✅" : "❌"} ${c.label}  기대 ${f(c.expected)} / 실제 ${f(c.actual)}`);
console.log(`\n미정산 ${result.unsettled.length}건, 당기 정산 ${result.settledNow.length}건, 조치 ${result.actions.length}건, 제안 ${result.suggestions.length}건`);
const byCat = new Map<string, number>();
for (const a of result.actions) byCat.set(a.category, (byCat.get(a.category) ?? 0) + 1);
console.log("  조치:", [...byCat].map(([k, v]) => `${k} ${v}`).join(", "));
for (const s of result.suggestions) console.log("  제안:", s.reason);
for (const w of result.warnings.slice(0, 20)) console.log("  경고:", w);
console.log("\n[연구비]");
for (const r of result.research) console.log(`  ${r.pin} 전기 ${f(r.prior)} 입금 ${f(r.deposit)} 집행 ${f(r.exec)} 반납 ${f(r.refund)} 잔액 ${f(r.balance)}`);

if (expectedPath) {
  type Exp = { wp: string; cust: string } & Record<AmountCol, number>;
  const exp = JSON.parse(readFileSync(expectedPath, "utf8")) as { unsettled: Exp[]; settled: Exp[] };
  const cols: AmountCol[] = ["L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA", "AB", "AC"];
  let bad = 0;
  const cmp = (label: string, mine: typeof result.unsettled, theirs: Exp[]) => {
    const m = new Map(mine.map((r) => [`${r.wp}|${r.cust}`, r]));
    const t = new Set(theirs.map((r) => `${r.wp}|${r.cust}`));
    for (const r of mine) if (!t.has(`${r.wp}|${r.cust}`)) console.log(`  [${label}] 엑셀에 없는 행: ${r.wp}|${r.cust}`);
    for (const e of theirs) {
      const r = m.get(`${e.wp}|${e.cust}`);
      if (!r) {
        console.log(`  [${label}] 계산에 없는 행: ${e.wp}|${e.cust}`);
        bad++;
        continue;
      }
      const d = cols.filter((c) => (e[c] ?? 0) !== r.v[c]).map((c) => `${c}: 엑셀 ${f(e[c])} / 계산 ${f(r.v[c])}`);
      if (d.length) {
        bad++;
        console.log(`  [${label}] ${e.wp}|${e.cust} ${d.join("; ")}`);
      }
    }
  };
  console.log("\n[행별 대조]");
  cmp("미정산", result.unsettled, exp.unsettled);
  cmp("당기정산", result.settledNow, exp.settled);
  console.log(bad ? `  불일치 ${bad}행` : "  모든 행 일치");
}

// 결과 파일 저장 후 다시 전기 자료로 읽어 왕복 확인 (OUT=경로)
if (process.env.OUT) {
  const out = process.env.OUT;
  buildWorkbook(result, inputs).then((buf) => {
    writeFileSync(out, Buffer.from(buf));
    const again = parseWorkbook("out", readSheets(readFileSync(out))).data.prior;
    console.log(`\n[왕복] ${out}`);
    console.log(`  전기로 읽은 미정산 ${again?.rows.length}건 (원래 ${result.unsettled.length}), 이력 ${again?.history.length}행, 라벨 "${again?.label}"`);
    console.log(`  총괄표 C/D: ${f(again?.summary?.C ?? null)} / ${f(again?.summary?.D ?? null)}`);
    console.log(`  연구비: ${JSON.stringify(again?.research)}  등록센터 ${again?.centers?.size}  조정 ${again?.adjustments.length}건`);
    console.log(`  버전 ${again?.version}  기준 설정 ${JSON.stringify(again?.settings)}`);
    const sumL = (again?.rows ?? []).reduce((s, r) => s + r.L, 0);
    console.log(`  선수수탁사업비 합계 일치: ${sumL === result.totals.unsettled.L}`);
  });
}
