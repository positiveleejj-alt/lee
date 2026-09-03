"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui";
import { periodLabel } from "@/lib/format";
import type { Account, FiscalPeriod, Segment } from "@/lib/types";
import { LineEditor, type EditableLine } from "../line-editor";
import { createEntry, updateEntry } from "../actions";

export function EntryForm({
  periods,
  accounts,
  segments,
  entry,
  initialLines,
}: {
  periods: FiscalPeriod[];
  accounts: Account[];
  segments: Segment[];
  entry?: { id: string; entry_date: string; period_id: string; description: string | null };
  initialLines?: EditableLine[];
}) {
  const isEdit = Boolean(entry);
  const [state, action, pending] = useActionState(
    isEdit ? updateEntry : createEntry,
    undefined,
  );

  const defaultPeriod =
    entry?.period_id ??
    periods.find((p) => {
      const today = new Date().toISOString().slice(0, 10);
      return today >= p.start_date && today <= p.end_date;
    })?.id ??
    periods[0]?.id ??
    "";

  const [periodId, setPeriodId] = useState(defaultPeriod);
  const period = periods.find((p) => p.id === periodId);

  const [entryDate, setEntryDate] = useState(
    entry?.entry_date ?? period?.end_date ?? new Date().toISOString().slice(0, 10),
  );

  return (
    <form action={action} className="space-y-4">
      {entry && <input type="hidden" name="id" value={entry.id} />}

      <Card title="전표 정보">
        <div className="grid gap-4 p-4 sm:grid-cols-4">
          <div>
            <label className="label" htmlFor="period_id">회계기간</label>
            <select
              id="period_id"
              name="period_id"
              className="input"
              value={periodId}
              onChange={(e) => {
                setPeriodId(e.target.value);
                const p = periods.find((x) => x.id === e.target.value);
                if (p && (entryDate < p.start_date || entryDate > p.end_date)) {
                  setEntryDate(p.end_date);
                }
              }}
              required
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {periodLabel(p)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="entry_date">전표일자</label>
            <input
              id="entry_date"
              name="entry_date"
              type="date"
              className="input"
              value={entryDate}
              min={period?.start_date}
              max={period?.end_date}
              onChange={(e) => setEntryDate(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description">적요</label>
            <input
              id="description"
              name="description"
              className="input"
              defaultValue={entry?.description ?? ""}
              placeholder="본사 공통 인건비 등"
            />
          </div>
        </div>
      </Card>

      <Card title="분개">
        <LineEditor accounts={accounts} segments={segments} initialLines={initialLines} />
      </Card>

      {state?.error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "저장 중..." : isEdit ? "수정 저장" : "저장"}
        </button>
        {!isEdit && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="post_now" className="size-4" />
            저장과 동시에 승인
          </label>
        )}
        <Link
          href={entry ? `/entries/${entry.id}` : "/entries"}
          className="btn-secondary ml-auto"
        >
          취소
        </Link>
      </div>
    </form>
  );
}
