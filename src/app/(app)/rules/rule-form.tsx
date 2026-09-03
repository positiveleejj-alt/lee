"use client";

import { useActionState, useRef } from "react";
import { Card } from "@/components/ui";
import { ALLOCATION_BASIS_LABEL, type AllocationBasis } from "@/lib/types";
import { saveRule } from "./actions";

const BASES: AllocationBasis[] = [
  "headcount",
  "revenue",
  "asset",
  "direct_cost",
  "area",
  "manual",
];

export function RuleForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(saveRule, undefined);

  return (
    <Card title="배부기준 등록">
      <form
        ref={formRef}
        action={async (fd) => {
          await action(fd);
          formRef.current?.reset();
        }}
        className="space-y-3 p-4"
      >
        <div>
          <label className="label" htmlFor="rule-code">코드</label>
          <input id="rule-code" name="code" className="input font-mono" placeholder="R-HEAD" required />
        </div>
        <div>
          <label className="label" htmlFor="rule-name">명칭</label>
          <input id="rule-name" name="name" className="input" placeholder="인원비율" required />
        </div>
        <div>
          <label className="label" htmlFor="rule-basis">기준 유형</label>
          <select id="rule-basis" name="basis" className="input" defaultValue="headcount">
            {BASES.map((b) => (
              <option key={b} value={b}>
                {ALLOCATION_BASIS_LABEL[b]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="rule-desc">설명</label>
          <input id="rule-desc" name="description" className="input" />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="is_default" className="size-4" />
          기본 배부기준으로 지정
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="is_active" defaultChecked className="size-4" />
          사용
        </label>

        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.message && <p className="text-sm text-emerald-700">{state.message}</p>}

        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? "저장 중..." : "등록"}
        </button>
      </form>
    </Card>
  );
}
