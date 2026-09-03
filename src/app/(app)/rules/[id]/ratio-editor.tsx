"use client";

import { useActionState, useMemo, useState } from "react";
import { Card } from "@/components/ui";
import { fmtNumber } from "@/lib/format";
import type { AllocationRatio, Segment } from "@/lib/types";
import { saveRatios } from "../actions";

export function RatioEditor({
  ruleId,
  fiscalYear,
  segments,
  ratios,
  writable,
}: {
  ruleId: string;
  fiscalYear: number;
  segments: Segment[];
  ratios: AllocationRatio[];
  writable: boolean;
}) {
  const [state, action, pending] = useActionState(saveRatios, undefined);

  const initial = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of segments) {
      const found = ratios.find((r) => r.segment_id === s.id);
      map[s.id] = found ? String(Number(found.driver_value)) : "";
    }
    return map;
  }, [segments, ratios]);

  const [values, setValues] = useState<Record<string, string>>(initial);

  const total = segments.reduce((sum, s) => {
    const n = Number(values[s.id]?.replace(/[,\s]/g, "") || 0);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);

  return (
    <Card
      title={`${fiscalYear === 0 ? "기본 (전 연도)" : `${fiscalYear}년`} 배부비율`}
    >
      <form action={action}>
        <input type="hidden" name="rule_id" value={ruleId} />
        <input type="hidden" name="fiscal_year" value={fiscalYear} />

        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>구분단위</th>
                <th className="w-48 text-right">기준값</th>
                <th className="w-32 text-right">배부비율</th>
              </tr>
            </thead>
            <tbody>
              {segments.map((s) => {
                const n = Number(values[s.id]?.replace(/[,\s]/g, "") || 0);
                const pct = total > 0 ? (Number.isFinite(n) ? n : 0) / total : 0;
                return (
                  <tr key={s.id}>
                    <td>
                      <span className="font-mono text-xs text-slate-500">{s.code}</span> {s.name}
                    </td>
                    <td>
                      <input
                        name={`driver[${s.id}]`}
                        className="input num"
                        inputMode="decimal"
                        value={values[s.id] ?? ""}
                        disabled={!writable}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                      />
                    </td>
                    <td className="num">
                      {total > 0 ? (
                        <span className={pct === 0 ? "text-slate-400" : "font-medium"}>
                          {(pct * 100).toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-semibold">
                <td className="px-3 py-2 text-right text-xs text-slate-600">합계</td>
                <td className="num px-3 py-2">{fmtNumber(total, 4)}</td>
                <td className="num px-3 py-2">{total > 0 ? "100.00%" : "-"}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {writable && (
          <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-3">
            <button type="submit" className="btn-primary" disabled={pending}>
              {pending ? "저장 중..." : "배부비율 저장"}
            </button>
            {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
            {state?.message && <span className="text-sm text-emerald-700">{state.message}</span>}
            {total === 0 && !state && (
              <span className="text-xs text-slate-500">
                기준값 합계가 0이면 이 기준으로 배부할 수 없습니다.
              </span>
            )}
          </div>
        )}
      </form>
    </Card>
  );
}
