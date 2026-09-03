"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card } from "@/components/ui";
import { periodLabel } from "@/lib/format";
import type { FiscalPeriod } from "@/lib/types";
import { importCsv } from "./actions";

const SAMPLE = `전표일자,적요,계정코드,구분코드,차변,대변,라인적요
2026-01-31,본사 공통 인건비,5100,COM,120000000,,1월 급여
2026-01-31,본사 공통 인건비,2100,COM,,120000000,미지급
2026-01-31,고속철도 시설사용료,1200,HSR,450000000,,
2026-01-31,고속철도 시설사용료,4100,HSR,,450000000,`;

export function ImportForm({ periods }: { periods: FiscalPeriod[] }) {
  const [state, action, pending] = useActionState(importCsv, undefined);

  const sampleHref =
    "data:text/csv;charset=utf-8," + encodeURIComponent("﻿" + SAMPLE);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <Card title="파일 업로드">
        <form action={action} className="space-y-4 p-4">
          <div>
            <label className="label" htmlFor="period_id">회계기간</label>
            <select id="period_id" name="period_id" className="input" required>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {periodLabel(p)}
                </option>
              ))}
            </select>
            {periods.length === 0 && (
              <p className="mt-1 text-xs text-red-600">마감되지 않은 회계기간이 없습니다.</p>
            )}
          </div>

          <div>
            <label className="label" htmlFor="file">CSV 파일</label>
            <input
              id="file"
              name="file"
              type="file"
              accept=".csv,text/csv"
              className="input py-1.5"
              required
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="post_now" className="size-4" />
            업로드와 동시에 승인 (차대가 일치하는 전표만)
          </label>

          {state?.error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <p className="font-medium">{state.error}</p>
              {state.rowErrors && state.rowErrors.length > 0 && (
                <ul className="mt-2 list-inside list-disc space-y-0.5 text-xs">
                  {state.rowErrors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {state?.message && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {state.message}{" "}
              <Link href="/entries" className="underline">전표 목록 보기</Link>
            </div>
          )}

          <button
            type="submit"
            className="btn-primary"
            disabled={pending || periods.length === 0}
          >
            {pending ? "업로드 중..." : "업로드"}
          </button>
        </form>
      </Card>

      <Card title="파일 형식">
        <div className="space-y-3 p-4 text-sm text-slate-700">
          <p>첫 줄은 헤더이며, 아래 순서의 7개 열이 필요합니다.</p>
          <ol className="list-inside list-decimal space-y-1 text-xs text-slate-600">
            <li>전표일자 (YYYY-MM-DD)</li>
            <li>적요 (같은 날짜·적요는 한 전표로 묶임)</li>
            <li>계정코드</li>
            <li>구분코드 (구분단위 코드)</li>
            <li>차변</li>
            <li>대변</li>
            <li>라인적요</li>
          </ol>
          <p className="text-xs text-slate-500">
            전표 단위로 차변과 대변 합계가 일치해야 하며, 하나라도 오류가 있으면 전체가
            등록되지 않습니다.
          </p>
          <pre className="overflow-x-auto rounded bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
{SAMPLE}
          </pre>
          <a href={sampleHref} download="구분회계_전표양식.csv" className="btn-secondary btn-sm">
            양식 내려받기
          </a>
        </div>
      </Card>
    </div>
  );
}
