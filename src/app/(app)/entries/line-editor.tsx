"use client";

import { useMemo, useState } from "react";
import { fmtAmount } from "@/lib/format";
import type { Account, Segment } from "@/lib/types";

export interface EditableLine {
  key: string;
  account_id: string;
  segment_id: string;
  debit: string;
  credit: string;
  memo: string;
}

let counter = 0;
const nextKey = () => `l${counter++}`;

export function emptyLine(): EditableLine {
  return { key: nextKey(), account_id: "", segment_id: "", debit: "", credit: "", memo: "" };
}

const num = (s: string) => {
  const n = Number(s.replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export function LineEditor({
  accounts,
  segments,
  initialLines,
}: {
  accounts: Account[];
  segments: Segment[];
  initialLines?: EditableLine[];
}) {
  const [lines, setLines] = useState<EditableLine[]>(
    initialLines?.length ? initialLines : [emptyLine(), emptyLine()],
  );

  const totals = useMemo(() => {
    const debit = lines.reduce((s, l) => s + num(l.debit), 0);
    const credit = lines.reduce((s, l) => s + num(l.credit), 0);
    return { debit, credit, diff: debit - credit };
  }, [lines]);

  const update = (key: string, patch: Partial<EditableLine>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const balanced = totals.diff === 0 && totals.debit > 0;

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th className="w-8 text-center">#</th>
              <th className="min-w-44">계정과목</th>
              <th className="min-w-36">구분단위</th>
              <th className="w-40 text-right">차변</th>
              <th className="w-40 text-right">대변</th>
              <th className="min-w-32">적요</th>
              <th className="w-10"></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={line.key}>
                <td className="text-center text-xs text-slate-400">{i + 1}</td>
                <td>
                  <select
                    name={`lines[${i}][account_id]`}
                    className="input"
                    value={line.account_id}
                    onChange={(e) => update(line.key, { account_id: e.target.value })}
                  >
                    <option value="">선택</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} {a.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    name={`lines[${i}][segment_id]`}
                    className="input"
                    value={line.segment_id}
                    onChange={(e) => update(line.key, { segment_id: e.target.value })}
                  >
                    <option value="">선택</option>
                    {segments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} {s.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    name={`lines[${i}][debit]`}
                    className="input num"
                    inputMode="numeric"
                    value={line.debit}
                    onChange={(e) =>
                      update(line.key, {
                        debit: e.target.value,
                        credit: e.target.value ? "" : line.credit,
                      })
                    }
                  />
                </td>
                <td>
                  <input
                    name={`lines[${i}][credit]`}
                    className="input num"
                    inputMode="numeric"
                    value={line.credit}
                    onChange={(e) =>
                      update(line.key, {
                        credit: e.target.value,
                        debit: e.target.value ? "" : line.debit,
                      })
                    }
                  />
                </td>
                <td>
                  <input
                    name={`lines[${i}][memo]`}
                    className="input"
                    value={line.memo}
                    onChange={(e) => update(line.key, { memo: e.target.value })}
                  />
                </td>
                <td className="text-center">
                  <button
                    type="button"
                    className="text-slate-400 hover:text-red-600"
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                    aria-label={`${i + 1}행 삭제`}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-medium">
              <td colSpan={3} className="px-3 py-2 text-right text-xs text-slate-600">
                합계
              </td>
              <td className="num px-3 py-2">{fmtAmount(totals.debit)}</td>
              <td className="num px-3 py-2">{fmtAmount(totals.credit)}</td>
              <td colSpan={2} className="px-3 py-2">
                {totals.diff === 0 ? (
                  totals.debit > 0 && (
                    <span className="badge bg-emerald-100 text-emerald-800">차대 일치</span>
                  )
                ) : (
                  <span className="badge bg-red-100 text-red-800">
                    차액 {fmtAmount(Math.abs(totals.diff))}
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-200 px-4 py-3">
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setLines((prev) => [...prev, emptyLine()])}
        >
          + 행 추가
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setLines((prev) => [...prev, emptyLine(), emptyLine(), emptyLine()])}
        >
          + 3행
        </button>
        {!balanced && (
          <span className="ml-auto text-xs text-slate-500">
            차변과 대변 합계가 일치해야 승인할 수 있습니다.
          </span>
        )}
      </div>
    </div>
  );
}
